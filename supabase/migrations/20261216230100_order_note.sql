-- Customer's note for the shop ("please pick ripe avocados"), and place_order takes it.

alter table orders add column note text check (length(note) <= 300);

drop function public.place_order(uuid, jsonb, payment_method, text, text, text, text, text, double precision, double precision, text, bigint);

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
    subtotal_minor, delivery_fee_minor, tip_minor, payment, payment_status, note)
  values (v_code, p_idempotency_key, p_shop, v_uid, v_shop.plan, 'KES',
    p_customer_name, p_customer_phone, p_estate, p_landmark, p_place, p_lat, p_lng,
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

revoke execute on function public.place_order from public, anon;
grant execute on function public.place_order to authenticated;
