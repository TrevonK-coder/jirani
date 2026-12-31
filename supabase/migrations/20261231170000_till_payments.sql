-- Customers pay the shop's own M-Pesa till (Buy Goods) instead of cash.
-- Jirani never holds or moves money, and is not connected to M-Pesa: the customer pays the till in
-- their own M-Pesa, types the code from the message, and the shop looks whether the money arrived.
-- A typed code is only a claim. An order is 'paid' when the shop says the money is there.
--   * set_shop_till(): only the shop's owner adds, changes or removes its till. Every change is logged.
--   * place_order(): a shop with a till is paid on the till, a shop without one in cash. The order
--     keeps the till it was placed with.
--   * send_mpesa_code(): the customer's code. One code works for one order.
--   * till_payment(): the shop says the money arrived (that also accepts the order) or did not.
--   * set_order_status(): cancelling an order that was, or may have been, paid marks the money as owed back.
--   * till_refund(): the shop says it sent the money back, or that it never came.
-- Safe for the app that is live now: columns are only added, no row changes, and that app never sends
-- 'mpesa' or a till. Apply this first, then deploy the app.

alter table public.orders
  add column till text,            -- the shop's till when the order was placed; null for cash
  add column mpesa_code text,      -- typed by the customer: a claim until the shop confirms
  add column mpesa_code_at timestamptz,
  add column paid_at timestamptz,  -- when the shop said the money arrived
  add column refund text;          -- 'due': the shop still has to send the money back; 'sent': it says it did
alter table public.orders
  add constraint orders_refund_known check (refund in ('due', 'sent')),
  add constraint orders_code_shape check (mpesa_code ~ '^[A-Z0-9]{10}$'),
  add constraint orders_code_needs_till check (mpesa_code is null or till is not null);

-- One M-Pesa payment pays one order: at the same shop, and on the same till (one owner, two shops).
create unique index orders_shop_code_once on public.orders (shop_id, mpesa_code) where mpesa_code is not null;
create unique index orders_till_code_once on public.orders (till, mpesa_code) where mpesa_code is not null;

-- ---------- The shop's till ----------

alter table public.shops add constraint shops_till_shape check (mpesa_till ~ '^[0-9]{5,7}$') not valid;

-- Staff can edit the rest of the shop, but where the money goes is the owner's alone.
revoke update (mpesa_till) on public.shops from authenticated;

create function public.set_shop_till(p_shop uuid, p_till text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_till text := nullif(regexp_replace(coalesce(p_till, ''), '[\s-]', '', 'g'), '');
  v_old text;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select mpesa_till into v_old from public.shops where id = p_shop and owner_id = v_uid for update;
  if not found then raise exception 'Only the shop''s owner can change the till' using errcode = '42501'; end if;
  if v_till ~ '^(\+?254|0)[17][0-9]{8}$' then raise exception 'That is a phone number. Type the till number, 5 to 7 digits'; end if;
  if v_till !~ '^[0-9]{5,7}$' then raise exception 'A till number has 5 to 7 digits'; end if;
  if v_till is not distinct from v_old then return; end if;
  update public.shops set mpesa_till = v_till where id = p_shop;
  insert into public.audit_logs (actor_id, action, resource_type, resource_id)
  values (v_uid, 'till ' || coalesce(v_old, 'none') || ' -> ' || coalesce(v_till, 'none'), 'shop', p_shop::text);
end $$;

-- ---------- Placing an order ----------

create or replace function public.place_order(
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
  p_tip_minor bigint default 0,
  p_note text default null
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
  v_name text := left(trim(coalesce(p_customer_name, '')), 80);
  v_landmark text := left(trim(coalesce(p_landmark, '')), 200);
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(length(p_idempotency_key), 0) < 8 then raise exception 'Missing checkout key'; end if;
  if coalesce(p_customer_phone, '') !~ '^(?:\+?254|0)[17][0-9]{8}$' then raise exception 'Use a Kenyan mobile number'; end if;
  if coalesce(p_tip_minor, 0) < 0 then raise exception 'Tip cannot be negative'; end if;
  if coalesce(p_tip_minor, 0) > 1000000 then raise exception 'That tip is too high'; end if;

  -- One checkout at a time per person: two copies of the same request cannot both pass the check below.
  perform pg_advisory_xact_lock(hashtextextended('place_order:' || v_uid::text, 0));

  select * into v_existing from public.orders where idempotency_key = p_idempotency_key;
  if found then
    if v_existing.customer_id is distinct from v_uid then raise exception 'Checkout key already used'; end if;
    return v_existing.id;
  end if;

  if v_name = '' then raise exception 'Add your name so the rider knows who to ask for'; end if;
  if v_landmark = '' then raise exception 'Describe where the rider should come'; end if;
  -- Same box as open_shop. NaN and infinity fail it too.
  if p_lat is null or p_lng is null or not (p_lat between -5 and 5.6 and p_lng between 33.5 and 42) then
    raise exception 'Put the pin where you are, inside Kenya';
  end if;
  if (select count(*) from public.orders where customer_id = v_uid and status = 'placed') >= 10 then
    raise exception 'You have 10 orders waiting for shops already. Wait for an answer, or cancel one';
  end if;

  select * into v_shop from public.shops where id = p_shop;
  if not found then raise exception 'Shop not found'; end if;
  if not v_shop.is_open then raise exception 'This shop is closed right now'; end if;
  -- A shop with a till is paid there; a shop without one takes cash. An app that was open while the
  -- shop changed this hears it here, instead of making an order that nobody can pay the right way.
  if p_payment = 'cash' and v_shop.mpesa_till is not null and not v_shop.demo then
    raise exception 'This shop now takes M-Pesa on its till, not cash. Open Jirani again and check the payment';
  end if;
  if p_payment = 'mpesa' and v_shop.mpesa_till is null then
    raise exception 'This shop takes cash for now. Check the payment and order again';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Your basket is empty'; end if;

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
    subtotal_minor, delivery_fee_minor, tip_minor, payment, payment_status, note, till)
  values (v_code, p_idempotency_key, p_shop, v_uid, v_shop.plan, 'KES',
    v_name, p_customer_phone, left(coalesce(p_estate, ''), 60), v_landmark, left(p_place, 120), p_lat, p_lng,
    v_sub, v_shop.delivery_fee_minor, coalesce(p_tip_minor, 0), p_payment,
    case when p_payment = 'cash' then 'cash_due' else 'pending' end::public.payment_status,
    nullif(left(trim(p_note), 300), ''),
    case when p_payment = 'mpesa' then v_shop.mpesa_till end)
  returning id into v_order;

  insert into public.order_lines (order_id, item_id, name, unit, emoji, price_minor, qty)
  select v_order, i.id, i.name, i.unit, i.emoji, i.price_minor, l.qty
  from jsonb_to_recordset(p_lines) as l(item_id uuid, qty int)
  join public.items i on i.id = l.item_id;

  insert into public.order_events (order_id, from_status, to_status, actor_id)
  values (v_order, null, 'placed', v_uid);

  return v_order;
end $$;

-- ---------- Moving an order along ----------

create or replace function public.set_order_status(p_order uuid, p_status public.order_status, p_rider uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  o public.orders;
  r public.riders;
  v_shop_team boolean;
  v_is_rider boolean;
  v_carrier boolean; -- may mark picked up and delivered
  v_fee bigint;
  v_tx uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;

  v_shop_team := private.is_shop_member(o.shop_id);
  v_is_rider := o.rider_id is not null and o.rider_id in (select private.my_rider_ids());
  v_carrier := v_is_rider or (v_shop_team and o.dispatch is not distinct from 'shop');

  if not (v_shop_team or v_is_rider or o.customer_id = v_uid) then
    raise exception 'This order is not yours' using errcode = '42501';
  end if;
  if p_status = o.status and p_status <> 'assigned' then return; end if; -- second tap: nothing to do

  if p_status = 'accepted' and o.status = 'placed' and v_shop_team then
    if o.payment_status not in ('paid', 'cash_due') then raise exception 'Check that the M-Pesa money arrived first'; end if;
  elsif p_status = 'assigned' and o.status in ('accepted', 'assigned') and v_shop_team then
    if p_rider is null then
      update public.orders set rider_id = null, dispatch = 'shop' where id = o.id; -- the shop brings it
    else
      -- Locked, so a rider cannot be removed in the same second the order is given to them.
      select * into r from public.riders where id = p_rider and active for share;
      if not found then raise exception 'Pick a rider'; end if;
      if not ((r.kind = 'shop' and r.shop_id = o.shop_id) or (r.kind = 'pool' and r.verified_at is not null and r.online and not r.demo)) then
        raise exception 'This rider cannot take this order';
      end if;
      update public.orders set rider_id = r.id, dispatch = r.kind::text::public.dispatch_kind where id = o.id;
    end if;
  elsif p_status = 'picked_up' and o.status = 'assigned' and v_carrier then
    null;
  elsif p_status = 'delivered' and o.status = 'picked_up' and v_carrier then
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
      (o.status in ('placed', 'accepted', 'assigned', 'picked_up') and v_shop_team)
      or (o.status = 'placed' and o.customer_id = v_uid)) then
    if o.till is not null then
      -- The money, if it came, is on the shop's till: only the shop can send it back, so say it is owed.
      -- A code nobody checked yet counts too: the shop looks, then says "sent back" or "never came".
      if o.payment_status = 'paid' or (o.payment_status = 'pending' and o.mpesa_code is not null) then
        update public.orders set refund = 'due' where id = o.id;
      else
        update public.orders set payment_status = 'failed' where id = o.id;
      end if;
    else
      update public.orders set payment_status = case payment_status
          when 'paid' then 'refunded'
          when 'pending' then 'failed'
          else payment_status end
      where id = o.id;
    end if;
  else
    -- Say why, in words a shop owner or customer understands.
    raise exception '%', case
        when o.status = 'cancelled' then 'This order was cancelled'
        when o.status = 'delivered' then 'This order is already delivered'
        when p_status in ('accepted', 'assigned') and not v_shop_team then 'Only the shop that got this order can do that'
        when p_status in ('picked_up', 'delivered') and not v_carrier then 'Only the rider with this order can do that'
        when p_status = 'cancelled' then 'The shop has already started on this order. Call them to cancel'
        when p_status = 'accepted' then 'This order is already accepted'
        else 'This order has moved on. Refresh to see where it is'
      end using errcode = '42501';
  end if;

  update public.orders set status = p_status, updated_at = now() where id = o.id;
  insert into public.order_events (order_id, from_status, to_status, actor_id)
  values (o.id, o.status, p_status, v_uid);
end $$;

-- ---------- Paying ----------

-- The customer's code. Also after a cancel, if they had already paid by then: the shop then sees money to send back.
create function public.send_mpesa_code(p_order uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  o public.orders;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.customer_id is distinct from v_uid then raise exception 'This order is not yours' using errcode = '42501'; end if;
  if o.till is null then raise exception 'This order is paid in cash'; end if;
  if v_code !~ '^[A-Z0-9]{10}$' or v_code !~ '[A-Z]' or v_code !~ '[0-9]' then
    raise exception 'An M-Pesa code has 10 letters and numbers, like the start of your M-Pesa message';
  end if;
  if o.mpesa_code = v_code and o.payment_status = 'pending' then return; end if; -- second tap
  if o.payment_status not in ('pending', 'failed') then raise exception 'The shop already has this payment'; end if;
  if not (o.status = 'placed' or (o.status = 'cancelled' and o.mpesa_code is null)) then
    raise exception 'This order has moved on. Call the shop about the payment';
  end if;
  begin
    update public.orders set mpesa_code = v_code, mpesa_code_at = now(), payment_status = 'pending', updated_at = now(),
      refund = case when o.status = 'cancelled' then 'due' end
    where id = o.id;
  exception when unique_violation then
    raise exception 'That code is already on another order. Use the code of the payment for this one';
  end;
end $$;

-- The shop looked at its M-Pesa. "Arrived" accepts the order in the same step, so a paid order never waits.
-- It works without a code too: the customer may have paid and lost their phone's battery.
create function public.till_payment(p_order uuid, p_arrived boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  o public.orders;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or not private.is_shop_member(o.shop_id) then
    raise exception 'Only the shop that got this order can do that' using errcode = '42501';
  end if;
  if o.till is null then raise exception 'This order is paid in cash'; end if;
  if p_arrived is null then raise exception 'Say whether the money arrived'; end if;
  if o.status = 'cancelled' then raise exception 'This order was cancelled'; end if;
  if o.payment_status = 'paid' then
    if p_arrived then return; end if; -- second tap
    raise exception 'You already said this money arrived';
  end if;
  if o.status <> 'placed' then raise exception 'This order has moved on. Refresh to see where it is'; end if;

  if p_arrived then
    update public.orders set payment_status = 'paid', paid_at = now(), status = 'accepted', updated_at = now() where id = o.id;
    insert into public.order_events (order_id, from_status, to_status, actor_id) values (o.id, o.status, 'accepted', v_uid);
  else
    if o.mpesa_code is null then raise exception 'The customer has not sent a code yet'; end if;
    update public.orders set payment_status = 'failed', updated_at = now() where id = o.id;
  end if;
end $$;

-- After a cancel: the shop sent the money back from its own M-Pesa, or the money never came.
create function public.till_refund(p_order uuid, p_sent boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or not private.is_shop_member(o.shop_id) then
    raise exception 'Only the shop that got this order can do that' using errcode = '42501';
  end if;
  if o.refund = 'sent' and p_sent then return; end if; -- second tap
  if o.refund is distinct from 'due' then raise exception 'There is no money to send back on this order'; end if;
  if p_sent is null then raise exception 'Say whether you sent the money back'; end if;
  if p_sent then
    update public.orders set refund = 'sent', payment_status = 'refunded', updated_at = now() where id = o.id;
  else
    if o.payment_status = 'paid' then raise exception 'You said this money arrived, so it has to go back'; end if;
    update public.orders set refund = null, payment_status = 'failed', updated_at = now() where id = o.id;
  end if;
end $$;

-- ---------- Who may call what ----------

revoke all on function public.set_shop_till, public.send_mpesa_code, public.till_payment, public.till_refund from public, anon;
grant execute on function public.set_shop_till, public.send_mpesa_code, public.till_payment, public.till_refund to authenticated;
