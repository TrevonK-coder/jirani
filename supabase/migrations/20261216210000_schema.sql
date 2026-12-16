-- Jirani – database v2 (Postgres / Supabase). Applied to the Supabase project "jirani" (eu-central-1).
-- Mirrors src/types.ts, src/market.ts and src/ledger.ts. Access rules and order functions
-- are in the next migration (20261216210100_security.sql); demo data in 20261216210200_seed.sql.
--
-- Rules taken from the marketplace spec (docs/ARCHITECTURE.md):
--   * money is stored as whole numbers of cents (*_minor bigint) next to a currency code, never as decimals;
--   * orders copy item names, prices and the address when they are placed;
--   * an M-Pesa payment is 'paid' only when the verified callback arrives, and each callback is processed once;
--   * Jirani's own money (passes, refunds, fees) goes through a double-entry ledger that must balance;
--   * every row that matters belongs to a country, so a second country is configuration, not a rebuild.

create extension if not exists "pgcrypto";

-- ---------- Countries ----------

create table countries (
  code text primary key,                 -- 'KE'
  name text not null,
  currency text not null,                -- 'KES'
  minor_units integer not null default 100,
  timezone text not null,                -- 'Africa/Nairobi'
  commission_rate numeric(5, 4) not null default 0.07, -- pay-per-sale plan
  active boolean not null default false
);
insert into countries (code, name, currency, timezone, commission_rate, active)
values ('KE', 'Kenya', 'KES', 'Africa/Nairobi', 0.07, true);

-- ---------- People and roles ----------

-- Everyone logs in with their phone number (Supabase phone OTP).
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  phone text unique,               -- from the phone sign-in
  country_code text not null default 'KE' references countries,
  created_at timestamptz not null default now()
);

-- One person can hold several roles, each limited to a scope:
-- ('shop_owner', 'shop', <shop id>), ('rider', 'shop', <shop id>), ('pool_rider', 'country', 'KE'), ('admin', 'country', 'KE').
create type app_role as enum ('customer', 'shop_owner', 'shop_staff', 'rider', 'pool_rider', 'support', 'finance', 'admin');
create table user_roles (
  user_id uuid not null references profiles on delete cascade,
  role app_role not null,
  scope_type text not null check (scope_type in ('platform', 'country', 'shop')),
  scope_id text not null,
  primary key (user_id, role, scope_type, scope_id)
);

-- ---------- Shops, items, riders ----------

create type shop_category as enum ('mboga', 'hardware', 'general', 'butchery', 'gas');
create type shop_plan as enum ('pass', 'commission'); -- daily pass, or pay per sale

create table shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,       -- stable readable id, e.g. 'shop-chebet' (matches the demo data)
  owner_id uuid references profiles on delete restrict, -- set when the owner signs up; Bill can list a shop first
  owner_name text not null,
  country_code text not null default 'KE' references countries,
  name text not null,
  tagline text not null default '',
  category shop_category not null,
  plan shop_plan not null default 'pass',
  estate text not null,            -- "Elgon View", "Kapsoya", ...
  town text not null default 'Eldoret',
  phone text not null,
  mpesa_till text,                 -- customers pay the shop directly
  delivery_fee_minor bigint not null default 5000 check (delivery_fee_minor >= 0),
  min_order_minor bigint not null default 0,
  prep_mins integer not null default 10,
  hours text not null default '',
  is_open boolean not null default false,
  lat double precision not null,   -- shop position on the map (WGS84)
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  shop_id uuid not null references shops on delete cascade,
  name text not null,
  emoji text not null default '🛍️',
  popular boolean not null default false,
  section text not null default 'Other',
  unit text not null,              -- "bunch", "kg", "piece"
  price_minor bigint not null check (price_minor > 0),
  image_url text,                  -- path under the app's public/ folder or a full https link
  in_stock boolean not null default true,   -- "iko / imeisha"
  created_at timestamptz not null default now()
);

-- A rider is either a shop's own boda (shop_id set) or a Jirani pool rider (shop_id null).
create type rider_kind as enum ('shop', 'pool');
create table riders (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  kind rider_kind not null default 'shop',
  shop_id uuid references shops on delete cascade,
  profile_id uuid references profiles on delete set null, -- set once the rider accepts the invite
  country_code text not null default 'KE' references countries,
  name text not null,
  phone text not null,
  plate text,
  rating numeric(2, 1),
  lat double precision,            -- pool riders: last known position, for ranking
  lng double precision,
  verified_at timestamptz,          -- pool riders: ID, licence and plate checked
  online boolean not null default false,
  active boolean not null default true,
  check ((kind = 'shop') = (shop_id is not null)),
  unique (shop_id, phone)
);

-- ---------- Orders ----------

create type order_status as enum ('placed', 'accepted', 'assigned', 'picked_up', 'delivered', 'cancelled');
create type payment_method as enum ('mpesa', 'cash');
create type payment_status as enum ('pending', 'paid', 'failed', 'cash_due', 'refunded');
create type dispatch_kind as enum ('shop', 'pool');

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,       -- short code people can read on the phone, e.g. JR-48213
  idempotency_key text not null unique, -- one per checkout: a repeated request returns the same order
  shop_id uuid not null references shops on delete restrict,
  customer_id uuid references profiles on delete set null,
  rider_id uuid references riders on delete set null,
  dispatch dispatch_kind,
  shop_plan shop_plan not null,    -- the shop's plan when the order was placed
  currency text not null default 'KES',
  -- copied when the order is placed, never rewritten:
  customer_name text not null,
  customer_phone text not null,
  estate text not null,
  landmark text not null,          -- what the rider looks for at the gate
  place text,                      -- street name for the pin, from OpenStreetMap
  lat double precision not null,   -- drop-off pin the customer set on the map
  lng double precision not null,
  subtotal_minor bigint not null,  -- worked out by the server from order_lines, never taken from the phone
  delivery_fee_minor bigint not null,
  tip_minor bigint not null default 0,
  payment payment_method not null,
  payment_status payment_status not null,
  status order_status not null default 'placed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table order_lines (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders on delete cascade,
  item_id uuid references items on delete set null,
  name text not null,
  unit text not null,
  emoji text not null default '🛍️',
  price_minor bigint not null,
  qty integer not null check (qty > 0)
);

create table order_events (            -- status history: who changed what, when
  id bigint generated always as identity primary key,
  order_id uuid not null references orders on delete cascade,
  from_status order_status,
  to_status order_status not null,
  actor_id uuid references profiles on delete set null,
  at timestamptz not null default now()
);

-- Rider's live position while delivering (latest point per rider; the app
-- subscribes with Supabase Realtime). Keep history only as long as needed.
create table rider_locations (
  rider_id uuid primary key references riders on delete cascade,
  lat double precision not null,
  lng double precision not null,
  heading real,
  updated_at timestamptz not null default now()
);

-- ---------- Payments ----------

-- One row per M-Pesa request (customer order, daily pass or fee settlement).
create table payments (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('order', 'day_pass', 'fees')),
  order_id uuid references orders on delete restrict,
  shop_id uuid references shops on delete restrict,
  provider text not null default 'mpesa', -- or an aggregator; see src/market.ts paymentMethods
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'KES',
  checkout_request_id text unique,         -- from the STK push request
  receipt text unique,                     -- M-Pesa receipt, set only by the verified callback
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- Every callback the provider sends, stored once. A repeat of the same event is ignored.
create table payment_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,          -- CheckoutRequestID + result, or the provider's own event id
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);

-- ---------- Plans: daily pass and pay-per-sale ----------

create type pass_status as enum ('pending', 'active', 'used', 'refunded');
create table day_passes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops on delete cascade,
  day date not null,                       -- Africa/Nairobi calendar day
  price_minor bigint not null,
  payment_id uuid references payments,
  status pass_status not null default 'pending',
  refunded_at timestamptz,
  unique (shop_id, day)
);

-- ---------- Ledger (Jirani's own books) ----------
-- Accounts as in src/ledger.ts: mpesa:paybill, receivable:<shop>, deferred:<shop>, revenue:pass, revenue:commission.

create table ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pass_paid', 'pass_earned', 'pass_refunded', 'commission', 'commission_paid')),
  ref text not null,                       -- receipt, order code or pass id
  shop_id uuid references shops,
  order_id uuid references orders,
  currency text not null default 'KES',
  created_at timestamptz not null default now(),
  unique (kind, ref)                       -- the same event is never booked twice
);

create table ledger_entries (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references ledger_transactions on delete restrict,
  account text not null,
  debit_minor bigint not null default 0 check (debit_minor >= 0),
  credit_minor bigint not null default 0 check (credit_minor >= 0),
  check ((debit_minor = 0) <> (credit_minor = 0))
);

-- Each transaction must balance; checked at commit so its lines can be inserted one by one.
create function ledger_balanced() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select coalesce(sum(debit_minor - credit_minor), 0) from public.ledger_entries where transaction_id = new.transaction_id) <> 0 then
    raise exception 'ledger transaction % does not balance', new.transaction_id;
  end if;
  return null;
end $$;
create constraint trigger ledger_entries_balanced after insert or update on ledger_entries
  deferrable initially deferred for each row execute function ledger_balanced();

-- Ledger rows are never edited or deleted; mistakes are fixed with a new reversing transaction.
revoke update, delete on ledger_transactions, ledger_entries from anon, authenticated;

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text not null,
  at timestamptz not null default now()
);

-- ---------- Indexes ----------

create index on items (shop_id);
create index on orders (shop_id, status);
create index on orders (rider_id, status);
create index on orders (customer_id);
create index on order_lines (order_id);
create index on order_events (order_id);
create index on payments (order_id);
create index on ledger_entries (transaction_id);
create index on ledger_entries (account);
create index on riders (kind, online) where active;

-- ---------- Row level security ----------
-- Switched on for every table; the policies are in 20261216210100_security.sql.
alter table countries enable row level security;
alter table profiles enable row level security;
alter table user_roles enable row level security;
alter table shops enable row level security;
alter table items enable row level security;
alter table riders enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;
alter table order_events enable row level security;
alter table rider_locations enable row level security;
alter table payments enable row level security;
alter table payment_events enable row level security;
alter table day_passes enable row level security;
alter table ledger_transactions enable row level security;
alter table ledger_entries enable row level security;
alter table audit_logs enable row level security;

-- Nightly job (Africa/Nairobi midnight): settle yesterday's passes. 'used' if the shop had a
-- delivered order (book pass_earned), else 'refunded' (book pass_refunded and send the M-Pesa refund).
