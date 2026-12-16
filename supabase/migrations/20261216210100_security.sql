-- Jirani – who can see and change what (row level security), and the order functions.
-- First version for Felix to review. Rules:
--   * anyone can browse countries, shops and items (the public catalogue);
--   * shop owners and staff manage only their own shop, items and riders;
--   * customers see only their own orders; a rider sees only orders given to them;
--   * orders are placed and moved only through place_order() and set_order_status(),
--     which work out prices on the server and check every step;
--   * payments, payment callbacks and the ledger are written only by the server (service role);
--   * a daily-pass shop can open only with a paid pass for today (Nairobi time).

-- ---------- Helper checks (private schema: not reachable through the API) ----------

create schema if not exists private;
grant usage on schema private to authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  )
$$;

-- Owner or staff of this shop.
create function private.is_shop_member(p_shop uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shops where id = p_shop and owner_id = (select auth.uid()))
      or exists (
        select 1 from public.user_roles
        where user_id = (select auth.uid())
          and role in ('shop_owner', 'shop_staff')
          and scope_type = 'shop' and scope_id = p_shop::text
      )
$$;

-- The rider rows that belong to the signed-in person.
create function private.my_rider_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.riders where profile_id = (select auth.uid())
$$;

-- Orders this person may see: their own, their shop's, or given to them as rider.
create function private.can_see_order(p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (o.customer_id = (select auth.uid())
        or private.is_shop_member(o.shop_id)
        or o.rider_id in (select private.my_rider_ids())
        or private.is_admin())
  )
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- New sign-ups get a profile ----------

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.phone, ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- Daily pass rule ----------

create function private.check_shop_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_open and not old.is_open and new.plan = 'pass' and not exists (
    select 1 from public.day_passes
    where shop_id = new.id and status = 'active'
      and day = (now() at time zone 'Africa/Nairobi')::date
  ) then
    raise exception 'Buy today''s pass first, or switch to pay per sale' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger shops_check_open before update of is_open on public.shops
  for each row execute function private.check_shop_open();

-- ---------- Table access ----------
-- Start from nothing, then give each role only what it needs.

revoke all on all tables in schema public from anon, authenticated;

grant select on countries, shops, items to anon, authenticated;
grant select on profiles, user_roles, riders, orders, order_lines, order_events,
  rider_locations, payments, day_passes, ledger_transactions, ledger_entries to authenticated;

grant update (full_name) on profiles to authenticated;
grant insert on shops to authenticated;
grant update (name, tagline, category, plan, estate, phone, mpesa_till, delivery_fee_minor,
  min_order_minor, prep_mins, hours, is_open, lat, lng) on shops to authenticated;
grant insert, delete on items to authenticated;
grant update (name, emoji, section, unit, price_minor, image_url, in_stock, popular) on items to authenticated;
grant insert on riders to authenticated;
grant update (name, phone, plate, online, active) on riders to authenticated;
grant insert on rider_locations to authenticated;
grant update (lat, lng, heading, updated_at) on rider_locations to authenticated;

-- countries
create policy "anyone reads countries" on countries for select to anon, authenticated using (true);

-- profiles
create policy "read own profile" on profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_admin());
create policy "edit own profile" on profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- user_roles: read your own; only admins / the server hand out roles
create policy "read own roles" on user_roles for select to authenticated
  using (user_id = (select auth.uid()) or private.is_admin());

-- shops
create policy "anyone reads shops" on shops for select to anon, authenticated using (true);
create policy "owner adds a shop" on shops for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "shop team edits shop" on shops for update to authenticated
  using (private.is_shop_member(id)) with check (private.is_shop_member(id));

-- items
create policy "anyone reads items" on items for select to anon, authenticated using (true);
create policy "shop team adds items" on items for insert to authenticated
  with check (private.is_shop_member(shop_id));
create policy "shop team edits items" on items for update to authenticated
  using (private.is_shop_member(shop_id)) with check (private.is_shop_member(shop_id));
create policy "shop team removes items" on items for delete to authenticated
  using (private.is_shop_member(shop_id));

-- riders
create policy "see riders you work with" on riders for select to authenticated
  using (
    profile_id = (select auth.uid())
    or (shop_id is not null and private.is_shop_member(shop_id))
    or exists (select 1 from orders o where o.rider_id = riders.id and o.customer_id = (select auth.uid()))
    or private.is_admin()
  );
create policy "shop team adds its riders" on riders for insert to authenticated
  with check (kind = 'shop' and private.is_shop_member(shop_id));
create policy "rider or shop team edits rider" on riders for update to authenticated
  using (profile_id = (select auth.uid()) or (shop_id is not null and private.is_shop_member(shop_id)))
  with check (profile_id = (select auth.uid()) or (shop_id is not null and private.is_shop_member(shop_id)));

-- rider_locations: the rider writes; shop team and the customer of an open order read
create policy "rider shares position" on rider_locations for insert to authenticated
  with check (rider_id in (select private.my_rider_ids()));
create policy "rider moves position" on rider_locations for update to authenticated
  using (rider_id in (select private.my_rider_ids())) with check (rider_id in (select private.my_rider_ids()));
create policy "see position of your delivery" on rider_locations for select to authenticated
  using (
    rider_id in (select private.my_rider_ids())
    or exists (
      select 1 from orders o
      where o.rider_id = rider_locations.rider_id and o.status in ('assigned', 'picked_up')
        and (o.customer_id = (select auth.uid()) or private.is_shop_member(o.shop_id))
    )
    or private.is_admin()
  );

-- orders, lines and history: read only; changes go through the functions below
create policy "see your orders" on orders for select to authenticated
  using (
    customer_id = (select auth.uid())
    or private.is_shop_member(shop_id)
    or rider_id in (select private.my_rider_ids())
    or private.is_admin()
  );
create policy "see lines of your orders" on order_lines for select to authenticated
  using (private.can_see_order(order_id));
create policy "see history of your orders" on order_events for select to authenticated
  using (private.can_see_order(order_id));

-- money: shop team sees its own; nobody writes from the app
create policy "see your payments" on payments for select to authenticated
  using (
    (order_id is not null and private.can_see_order(order_id))
    or (shop_id is not null and private.is_shop_member(shop_id))
    or private.is_admin()
  );
create policy "shop team sees its passes" on day_passes for select to authenticated
  using (private.is_shop_member(shop_id) or private.is_admin());
create policy "shop team sees its books" on ledger_transactions for select to authenticated
  using ((shop_id is not null and private.is_shop_member(shop_id)) or private.is_admin());
create policy "shop team sees its book lines" on ledger_entries for select to authenticated
  using (exists (
    select 1 from ledger_transactions t
    where t.id = ledger_entries.transaction_id
      and ((t.shop_id is not null and private.is_shop_member(t.shop_id)) or private.is_admin())
  ));
-- payment_events and audit_logs: no app access at all (server only).

-- ---------- Placing an order ----------
-- p_lines: [{"item_id": "<uuid>", "qty": 2}, ...]. Prices, names and totals come from the
-- database, never from the phone. Calling again with the same p_idempotency_key returns
-- the same order instead of making a second one.

create function public.place_order(
  p_shop uuid,
  p_lines jsonb,
  p_payment payment_method,
  p_idempotency_key text,
  p_customer_name text,
  p_customer_phone text,
  p_estate text,
  p_landmark text,
  p_lat double precision,
  p_lng double precision,
  p_place text default null,
  p_tip_minor bigint default 0
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_existing public.orders;
  v_order uuid;
  v_code text;
  v_sub bigint;
  v_count int;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(length(p_idempotency_key), 0) < 8 then raise exception 'Missing checkout key'; end if;
  if p_customer_phone !~ '^(?:\+?254|0)[17][0-9]{8}$' then raise exception 'Use a Kenyan mobile number'; end if;
  if coalesce(p_tip_minor, 0) < 0 then raise exception 'Tip cannot be negative'; end if;

  select * into v_existing from public.orders where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.customer_id is distinct from v_uid then raise exception 'Checkout key already used'; end if;
    return v_existing.id;
  end if;

  select * into v_shop from public.shops where id = p_shop;
  if not found then raise exception 'Shop not found'; end if;
  if not v_shop.is_open then raise exception 'This shop is closed right now'; end if;

  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Your basket is empty'; end if;

  -- every line must be a real, in-stock item of this shop, with a sensible quantity
  select count(*), coalesce(sum(i.price_minor * l.qty), 0)
    into v_count, v_sub
  from jsonb_to_recordset(p_lines) as l(item_id uuid, qty int)
  join public.items i on i.id = l.item_id and i.shop_id = p_shop and i.in_stock
  where l.qty between 1 and 99;
  if v_count <> jsonb_array_length(p_lines) then raise exception 'Some items are no longer available'; end if;
  if v_sub < v_shop.min_order_minor then raise exception 'Below this shop''s minimum order'; end if;

  loop
    v_code := 'JR-' || lpad((floor(random() * 100000))::int::text, 5, '0');
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;

  insert into public.orders (code, idempotency_key, shop_id, customer_id, shop_plan, currency,
    customer_name, customer_phone, estate, landmark, place, lat, lng,
    subtotal_minor, delivery_fee_minor, tip_minor, payment, payment_status)
  values (v_code, p_idempotency_key, p_shop, v_uid, v_shop.plan, 'KES',
    p_customer_name, p_customer_phone, p_estate, p_landmark, p_place, p_lat, p_lng,
    v_sub, v_shop.delivery_fee_minor, coalesce(p_tip_minor, 0), p_payment,
    case when p_payment = 'cash' then 'cash_due' else 'pending' end::public.payment_status)
  returning id into v_order;

  insert into public.order_lines (order_id, item_id, name, unit, emoji, price_minor, qty)
  select v_order, i.id, i.name, i.unit, i.emoji, i.price_minor, l.qty
  from jsonb_to_recordset(p_lines) as l(item_id uuid, qty int)
  join public.items i on i.id = l.item_id;

  insert into public.order_events (order_id, from_status, to_status, actor_id)
  values (v_order, null, 'placed', v_uid);

  -- M-Pesa: the STK push and its callback are handled by the server (Edge Function, next step).
  return v_order;
end $$;

-- ---------- Moving an order along ----------
-- shop team: placed → accepted (once paid, or cash) → assigned (with a rider); can cancel before pick-up
-- rider given the order: assigned → picked_up → delivered
-- customer: can cancel while still 'placed'

create function public.set_order_status(p_order uuid, p_status order_status, p_rider uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  o public.orders;
  r public.riders;
  v_shop_team boolean;
  v_is_rider boolean;
  v_fee bigint;
  v_tx uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;

  v_shop_team := private.is_shop_member(o.shop_id);
  v_is_rider := o.rider_id is not null and o.rider_id in (select private.my_rider_ids());

  if p_status = 'accepted' and o.status = 'placed' and v_shop_team then
    if o.payment_status not in ('paid', 'cash_due') then raise exception 'Waiting for M-Pesa'; end if;
  elsif p_status = 'assigned' and o.status = 'accepted' and v_shop_team then
    select * into r from public.riders where id = p_rider and active;
    if not found then raise exception 'Pick a rider'; end if;
    if not ((r.kind = 'shop' and r.shop_id = o.shop_id) or (r.kind = 'pool' and r.verified_at is not null and r.online)) then
      raise exception 'This rider cannot take this order';
    end if;
    update public.orders set rider_id = r.id, dispatch = r.kind::text::public.dispatch_kind where id = o.id;
  elsif p_status = 'picked_up' and o.status = 'assigned' and v_is_rider then
    null;
  elsif p_status = 'delivered' and o.status = 'picked_up' and v_is_rider then
    if o.payment_status = 'cash_due' then
      update public.orders set payment_status = 'paid' where id = o.id;
    end if;
    -- pay-per-sale shops: book Jirani's fee on the goods (not delivery or tip)
    if o.shop_plan = 'commission' then
      select round(o.subtotal_minor / 100.0 * c.commission_rate) * 100 into v_fee
      from public.shops s join public.countries c on c.code = s.country_code where s.id = o.shop_id;
      if v_fee > 0 then
        insert into public.ledger_transactions (kind, ref, shop_id, order_id, currency)
        values ('commission', o.code, o.shop_id, o.id, o.currency)
        on conflict (kind, ref) do nothing
        returning id into v_tx;
        if v_tx is not null then
          insert into public.ledger_entries (transaction_id, account, debit_minor, credit_minor) values
            (v_tx, 'receivable:' || o.shop_id, v_fee, 0),
            (v_tx, 'revenue:commission', 0, v_fee);
        end if;
      end if;
    end if;
  elsif p_status = 'cancelled' and (
      (o.status in ('placed', 'accepted', 'assigned') and v_shop_team)
      or (o.status = 'placed' and o.customer_id = v_uid)) then
    update public.orders set payment_status = case payment_status
        when 'paid' then 'refunded'      -- the M-Pesa reversal itself is sent by the server
        when 'pending' then 'failed'
        else payment_status end
    where id = o.id;
  else
    raise exception 'You cannot move this order from % to %', o.status, p_status using errcode = '42501';
  end if;

  update public.orders set status = p_status, updated_at = now() where id = o.id;
  insert into public.order_events (order_id, from_status, to_status, actor_id)
  values (o.id, o.status, p_status, v_uid);
end $$;

revoke execute on function public.place_order, public.set_order_status from public, anon;
grant execute on function public.place_order, public.set_order_status to authenticated;

-- Live updates for the order screens (Supabase Realtime still applies the rules above).
alter publication supabase_realtime add table orders, order_events, rider_locations;
