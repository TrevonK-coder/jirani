-- Found by the full test of 31 Dec 2026. The app already sends good values; these stop anyone who
-- calls the database directly, and two requests in the same second.
--   * place_order(): refuses an order with no items (a missing list slipped through), without a name
--     or landmark, with a pin outside Kenya, or with a silly tip; cuts very long text; at most 10
--     orders per person waiting for an answer; one checkout at a time per person.
--   * set_order_status(): locks the rider while giving them an order.
-- Same names, arguments and rights as before: only the bodies change.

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
    subtotal_minor, delivery_fee_minor, tip_minor, payment, payment_status, note)
  values (v_code, p_idempotency_key, p_shop, v_uid, v_shop.plan, 'KES',
    v_name, p_customer_phone, left(coalesce(p_estate, ''), 60), v_landmark, left(p_place, 120), p_lat, p_lng,
    v_sub, v_shop.delivery_fee_minor, coalesce(p_tip_minor, 0), p_payment,
    case when p_payment = 'cash' then 'cash_due' else 'pending' end::public.payment_status,
    nullif(left(trim(p_note), 300), ''))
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
    if o.payment_status not in ('paid', 'cash_due') then raise exception 'Waiting for M-Pesa'; end if;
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
    update public.orders set payment_status = case payment_status
        when 'paid' then 'refunded'      -- the M-Pesa reversal itself is sent by the server
        when 'pending' then 'failed'
        else payment_status end
    where id = o.id;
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
