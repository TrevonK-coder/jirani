-- Real merchants and riders, without SMS codes.
--   * open_shop(): any signed-in person opens their own shop. The owner is the signed-in
--     user, never something the phone sends.
--   * add_rider() / rider_code() / join_shop(): a shop adds its rider and gets a one-time
--     code; the rider signs in with their own account and types it in.
--   * set_order_status(): a small shop can deliver by itself, a shop can change the rider
--     before pick-up, and refusals say why in plain words. Who may accept is unchanged:
--     only the owner or staff of the shop that got the order.
--   * shops.demo / riders.demo: marks the made-up Eldoret shops and riders. They are hidden
--     in the next migration (20261231020100_hide_demo.sql).

-- ---------- Demo flag ----------

alter table public.shops add column demo boolean not null default false;
alter table public.riders add column demo boolean not null default false;

update public.shops set demo = true
where owner_id is null
  and slug in ('shop-wanjiku', 'shop-baraka', 'shop-chebet', 'shop-kimani', 'shop-kiprop', 'shop-akinyi');
update public.riders set demo = true
where profile_id is null
  and slug in ('rider-otieno', 'rider-kibet', 'rider-wafula', 'rider-juma', 'rider-cheruiyot', 'rider-mutai', 'rider-ouma',
               'pool-kiptoo', 'pool-wekesa', 'pool-njeri', 'pool-rotich');

-- The demo phone numbers are made up and could belong to a real person one day:
-- confirming such a number must not hand over a demo shop or rider.
create or replace function private.link_by_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.kenya_local(new.phone);
begin
  if new.phone_confirmed_at is null or v_phone is null or v_phone = '' then
    return new;
  end if;
  update public.profiles set phone = v_phone where id = new.id and phone is distinct from v_phone;
  update public.shops set owner_id = new.id where owner_id is null and not demo and private.kenya_local(phone) = v_phone;
  update public.riders set profile_id = new.id where profile_id is null and not demo and active and private.kenya_local(phone) = v_phone;
  return new;
end $$;

-- ---------- Opening a shop ----------

-- Shops and riders are now added only through the functions below, so the phone cannot
-- choose the owner, the rider's account, the demo flag or a rating.
revoke insert on public.shops from authenticated;
revoke insert on public.riders from authenticated;
drop policy "owner adds a shop" on public.shops;
drop policy "shop team adds its riders" on public.riders;

create function public.open_shop(
  p_name text,
  p_owner_name text,
  p_category public.shop_category,
  p_estate text,
  p_phone text,
  p_lat double precision,
  p_lng double precision
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_owner text := regexp_replace(trim(coalesce(p_owner_name, '')), '\s+', ' ', 'g');
  v_phone text := private.kenya_local(p_phone);
  v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if length(v_name) not between 2 and 60 then raise exception 'Give your shop a name of 2 to 60 letters'; end if;
  if length(v_owner) not between 2 and 60 then raise exception 'Add your own name'; end if;
  if coalesce(v_phone, '') !~ '^0[17][0-9]{8}$' then raise exception 'Use a Kenyan mobile number, like 0712 345 678'; end if;
  if p_category is null then raise exception 'Choose what you sell'; end if;
  if length(trim(coalesce(p_estate, ''))) not between 2 and 60 then raise exception 'Choose your estate'; end if;
  if p_lat is null or p_lng is null or p_lat not between -5 and 5.6 or p_lng not between 33.5 and 42 then
    raise exception 'Put the pin on your shop, inside Kenya';
  end if;

  -- One at a time per person, so a double tap cannot open two shops.
  perform pg_advisory_xact_lock(hashtextextended('open_shop:' || v_uid::text, 0));
  select id into v_id from public.shops where owner_id = v_uid and lower(name) = lower(v_name);
  if found then return v_id; end if;
  if (select count(*) from public.shops where owner_id = v_uid) >= 3 then
    raise exception 'One account can have up to 3 shops';
  end if;

  -- Pay per sale: a daily-pass shop cannot open until M-Pesa is connected.
  insert into public.shops (slug, owner_id, owner_name, name, category, plan, estate, phone,
    delivery_fee_minor, min_order_minor, prep_mins, hours, is_open, lat, lng)
  values ('s-' || replace(gen_random_uuid()::text, '-', ''), v_uid, v_owner, v_name, p_category, 'commission',
    trim(p_estate), v_phone, 5000, 0, 10, '7am – 8pm', false, p_lat, p_lng)
  returning id into v_id;
  update public.profiles set full_name = v_owner where id = v_uid and full_name = '';
  return v_id;
end $$;

-- Shop details people can edit: keep them sensible. (Money columns already refuse nonsense.)
alter table public.shops
  add constraint shops_name_length check (length(trim(name)) between 2 and 60) not valid,
  add constraint shops_text_length check (length(tagline) <= 120 and length(hours) <= 60 and length(owner_name) <= 60) not valid,
  add constraint shops_min_order_sane check (min_order_minor between 0 and 10000000) not valid,
  add constraint shops_fee_sane check (delivery_fee_minor <= 1000000) not valid,
  add constraint shops_prep_sane check (prep_mins between 1 and 240) not valid;
alter table public.items
  add constraint items_text_length check (length(trim(name)) between 1 and 80 and length(trim(unit)) between 1 and 30 and length(section) <= 40 and length(emoji) <= 16) not valid,
  add constraint items_price_sane check (price_minor <= 1000000000) not valid;

-- The daily-pass rule also covers switching an open shop to the pass plan.
create or replace function private.check_shop_open() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_open and new.plan = 'pass' and (not old.is_open or old.plan <> 'pass') and not exists (
    select 1 from public.day_passes
    where shop_id = new.id and status = 'active'
      and day = (now() at time zone 'Africa/Nairobi')::date
  ) then
    raise exception 'Buy today''s pass first, or switch to pay per sale' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger shops_check_open on public.shops;
create trigger shops_check_open before update of is_open, plan on public.shops
  for each row execute function private.check_shop_open();

-- ---------- Riders join with a one-time code ----------

create table private.rider_codes (
  rider_id uuid primary key references public.riders on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);
alter table private.rider_codes enable row level security;
create table private.join_attempts (
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now()
);
create index join_attempts_user on private.join_attempts (user_id, at);
alter table private.join_attempts enable row level security;

-- A fresh code for a rider who has not joined yet. Replaces any earlier code.
create function private.new_rider_code(p_rider uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
begin
  insert into private.rider_codes (rider_id, code, expires_at) values (p_rider, v_code, now() + interval '7 days')
  on conflict (rider_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return v_code;
end $$;

create function public.add_rider(p_shop uuid, p_name text, p_phone text, p_plate text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := private.kenya_local(p_phone);
  v_name text := trim(coalesce(p_name, ''));
  r public.riders;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not private.is_shop_member(p_shop) then raise exception 'Only the shop''s owner can add riders' using errcode = '42501'; end if;
  if length(v_name) not between 2 and 60 then raise exception 'Add the rider''s name'; end if;
  if coalesce(v_phone, '') !~ '^0[17][0-9]{8}$' then raise exception 'Use a Kenyan mobile number, like 0712 345 678'; end if;

  select * into r from public.riders where shop_id = p_shop and phone = v_phone for update;
  if found and r.active then raise exception 'You already have a rider with that number'; end if;
  if found then
    -- Added back after being removed: they join again with a new code.
    update public.riders set name = v_name, plate = nullif(left(trim(p_plate), 20), ''), active = true, online = false, profile_id = null
    where id = r.id;
  else
    if (select count(*) from public.riders where shop_id = p_shop and active) >= 30 then raise exception 'A shop can have up to 30 riders'; end if;
    insert into public.riders (kind, shop_id, name, phone, plate)
    values ('shop', p_shop, v_name, v_phone, nullif(left(trim(p_plate), 20), ''))
    returning * into r;
  end if;
  return jsonb_build_object('id', r.id, 'code', private.new_rider_code(r.id));
end $$;

create function public.rider_code(p_rider uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.riders;
begin
  select * into r from public.riders where id = p_rider and active;
  if not found or r.shop_id is null or not private.is_shop_member(r.shop_id) then
    raise exception 'Only the shop''s owner can do this' using errcode = '42501';
  end if;
  if r.profile_id is not null then raise exception '% has already joined', r.name; end if;
  return private.new_rider_code(r.id);
end $$;

-- Returns {ok, error} instead of raising, so a wrong try is still counted (10 an hour).
create function public.join_shop(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  v_rider uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('join_shop:' || v_uid::text, 0));
  delete from private.join_attempts where at < now() - interval '1 day';
  if (select count(*) from private.join_attempts where user_id = v_uid and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'Too many tries. Wait an hour, or ask the shop for a new code');
  end if;
  insert into private.join_attempts (user_id) values (v_uid);

  delete from private.rider_codes c using public.riders r
  where c.code = v_code and c.expires_at > now() and r.id = c.rider_id and r.active and r.profile_id is null
  returning c.rider_id into v_rider;
  if v_rider is null then
    return jsonb_build_object('ok', false, 'error', 'That code is wrong or too old. Ask the shop for a new one');
  end if;
  update public.riders set profile_id = v_uid, online = true where id = v_rider;
  return jsonb_build_object('ok', true, 'rider', v_rider);
end $$;

create function public.remove_rider(p_rider uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.riders;
begin
  select * into r from public.riders where id = p_rider for update;
  if not found or r.shop_id is null or not private.is_shop_member(r.shop_id) then
    raise exception 'Only the shop''s owner can do this' using errcode = '42501';
  end if;
  if exists (select 1 from public.orders where rider_id = r.id and status in ('assigned', 'picked_up')) then
    raise exception '% has a delivery now. Finish it or change the rider first', r.name;
  end if;
  delete from private.rider_codes where rider_id = r.id;
  -- Past orders keep the rider's name; the account link goes, so they stop seeing the shop's orders.
  update public.riders set active = false, online = false, profile_id = null where id = r.id;
end $$;

-- ---------- Moving an order along ----------
-- shop team: placed → accepted (once paid, or cash) → assigned (one of its riders, a pool rider,
--   or nobody: the shop delivers it itself). Until pick-up it can change the rider.
-- rider given the order: assigned → picked_up → delivered.
-- shop team can also do those two steps, except when a Jirani pool rider has the order:
--   small shops deliver themselves, and a rider's phone can die.
-- shop team can cancel until it is delivered (customer not home); the customer only while 'placed'.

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
      select * into r from public.riders where id = p_rider and active;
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

-- ---------- Who may call what ----------

revoke all on function private.new_rider_code(uuid) from public, anon, authenticated;
revoke all on function public.open_shop, public.add_rider, public.rider_code, public.join_shop, public.remove_rider from public, anon;
grant execute on function public.open_shop, public.add_rider, public.rider_code, public.join_shop, public.remove_rider to authenticated;
