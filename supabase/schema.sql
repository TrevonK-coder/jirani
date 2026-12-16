-- Jirani – first database draft (Postgres / Supabase).
-- Mirrors src/types.ts. Not wired up yet: the app currently runs on the
-- local demo store (src/store.tsx). Review with the team before applying.

create extension if not exists "pgcrypto";

-- Everyone logs in with their phone number (Supabase phone OTP).
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  phone text not null unique,
  created_at timestamptz not null default now()
);

create type shop_category as enum ('mboga', 'hardware', 'general', 'butchery');

create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles on delete restrict,
  name text not null,
  category shop_category not null,
  estate text not null,           -- "Elgon View", "Kapsoya", ...
  town text not null default 'Eldoret',
  phone text not null,
  mpesa_till text,                 -- v1: customer pays the shop directly
  delivery_fee integer not null default 50 check (delivery_fee >= 0), -- KES
  is_open boolean not null default true,
  lat double precision not null,   -- shop position on the map (WGS84)
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops on delete cascade,
  name text not null,
  unit text not null,              -- "bunch", "kg", "piece"
  price integer not null check (price > 0), -- KES, whole shillings
  in_stock boolean not null default true,   -- "iko / imeisha"
  created_at timestamptz not null default now()
);

-- A rider belongs to one shop (the shop's own trusted boda).
create table riders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops on delete cascade,
  profile_id uuid references profiles on delete set null, -- set once the rider accepts the invite
  name text not null,
  phone text not null,
  plate text,
  active boolean not null default true,
  unique (shop_id, phone)
);

create type order_status as enum ('placed', 'accepted', 'assigned', 'picked_up', 'delivered', 'cancelled');
create type payment_method as enum ('mpesa_till', 'cash');

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,       -- short code people can read on the phone, e.g. JR-48213
  shop_id uuid not null references shops on delete restrict,
  customer_id uuid references profiles on delete set null,
  rider_id uuid references riders on delete set null,
  customer_name text not null,
  customer_phone text not null,
  estate text not null,
  landmark text not null,          -- what the rider looks for at the gate
  place text,                      -- street name for the pin, from OpenStreetMap
  lat double precision not null,   -- drop-off pin the customer set on the map
  lng double precision not null,
  delivery_fee integer not null,
  payment payment_method not null,
  status order_status not null default 'placed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Rider's live position while delivering (latest point per rider; the app
-- subscribes to changes with Supabase Realtime to move the boda on the map).
create table rider_locations (
  rider_id uuid primary key references riders on delete cascade,
  lat double precision not null,
  lng double precision not null,
  heading real,
  updated_at timestamptz not null default now()
);

-- Prices are copied onto the order so later price changes don't rewrite history.
create table order_lines (
  id bigint generated always as identity primary key,
  order_id uuid not null references orders on delete cascade,
  item_id uuid references items on delete set null,
  name text not null,
  unit text not null,
  price integer not null,
  qty integer not null check (qty > 0)
);

create index on order_lines (order_id);

create index on items (shop_id);
create index on orders (shop_id, status);
create index on orders (rider_id, status);
create index on orders (customer_id);

-- TODO before launch: row level security policies
--   * customers see only their own orders
--   * shop owners see/edit only their shop, items, riders and orders
--   * riders see only orders assigned to them
alter table profiles enable row level security;
alter table shops enable row level security;
alter table items enable row level security;
alter table riders enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;

-- Daily pass: a shop pays once per day to be open (see docs/BUSINESS_MODEL.md).
create type pass_status as enum ('pending', 'active', 'used', 'refunded');

create table day_passes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops on delete cascade,
  day date not null,                       -- Africa/Nairobi calendar day
  price integer not null,                  -- KES
  mpesa_checkout_id text,                  -- STK push CheckoutRequestID
  mpesa_receipt text,                      -- e.g. SHFX4PWDN
  status pass_status not null default 'pending',
  paid_at timestamptz,
  refunded_at timestamptz,
  unique (shop_id, day)
);
alter table day_passes enable row level security;
alter table rider_locations enable row level security;
-- A nightly job settles yesterday's passes: 'used' if the shop had a delivered order, else 'refunded'.
-- A shop can only set shops.is_open = true when it has an 'active' pass for today (enforce in a policy or trigger).
