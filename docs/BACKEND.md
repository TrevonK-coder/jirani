# Backend (Supabase)

Jirani's real database is the Supabase project **`jirani`** (free plan, region Frankfurt `eu-central-1`,
project ref `kupjwgpyhmosujuugsoj`). It is separate from the other Glad To Build apps.

- API URL: `https://kupjwgpyhmosujuugsoj.supabase.co`
- The app uses the **publishable** key only (`src/lib/supabase.ts`). It is safe in the app because the
  database rules below decide what it can read or change. The secret / service-role key must never go
  in the app, the repo or a chat. Felix and Trevon get it from the Supabase dashboard when needed.
- Override both with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` if we ever move projects.

## What is in it

| Migration | What it does |
|---|---|
| `20261216210000_schema.sql` | Tables: countries, profiles, roles with scope, shops, items, riders, orders, order lines and history, rider positions, payments, payment callbacks, daily passes, ledger, audit log. Money in cents. |
| `20261216210100_security.sql` | Who can see and change what (row level security), the daily-pass rule, a profile for every new sign-up, and the two order functions. |
| `20261216210200_seed.sql` | The demo Eldoret shops, 51 items and 11 riders from `src/data/seed.ts`. |

### Access rules (first version, for Felix to review)

- Anyone can browse countries, shops and items.
- Shop owners and staff change only their own shop, items and riders.
- Customers see only their own orders; a rider sees only orders given to them; a stranger sees nothing.
- Nobody writes orders directly. Two functions do it and check every step:
  - `place_order(...)`: prices, names and totals come from the database, never from the phone; items must
    belong to that shop and be in stock; the shop must be open; the minimum order is checked; the same
    checkout key returns the same order (no double orders).
  - `set_order_status(order, status, rider)`: shop accepts (only once M-Pesa is paid, or cash), assigns its
    own rider or a checked pool rider; the rider picks up and delivers; the customer can cancel only
    while the order is still new. Delivering a pay-per-sale order books Jirani's 7% fee in the ledger.
- Payments, payment callbacks and the ledger are written only by the server (service role).
- A daily-pass shop cannot open without a paid pass for today (Nairobi time).

Supabase's security advisor flags the two order functions because they run with extra rights: that is
on purpose (they are the only way to change orders and check the caller themselves). It also notes that
`payment_events` and `audit_logs` have no rules: on purpose, the app has no access to them at all.

### Tested (16 Dec 2026)

A full order was run inside the database as a customer, the shop owner, the rider, a stranger and a
logged-out visitor, then rolled back. All passed:

- visitor sees shops and items, not orders or riders
- double checkout → one order; KSh 200 subtotal worked out by the server
- an item from another shop is refused; a customer can't change a price or accept their own order
- a stranger sees no orders and can't edit a shop
- owner sees the order and only their rider, changes their own prices, not another shop's
- placed › accepted › assigned › picked up › delivered; cash marked paid; 7% fee (KSh 14) booked
- a daily-pass shop can't open without today's pass

## What the app uses today

The app reads **shops, items and prices** from the database when online (and keeps the demo data when
offline). Open/closed, plan and stock stay as set on the phone for now, so the demo still works.
Orders, passes and fees still live on the phone until sign-in is in.

## Next steps

1. **Sign-in with phone number (OTP).** Needs an SMS provider in Supabase (Twilio, MessageBird or
   Vonage; or Africa's Talking through a small hook). About KSh 1 per SMS. Test numbers with fixed codes
   are free for us while building.
2. **Orders in the database.** Checkout calls `place_order`; shop and rider screens call
   `set_order_status` and get live updates (Realtime is already on for orders and rider positions).
3. **M-Pesa.** An Edge Function sends the STK push and receives the callback (Daraja sandbox first).
4. **Felix:** review the rules in `20261216210100_security.sql`, then run the spec's 12 critical scenarios.

## Changing the database

Write a new file in `supabase/migrations/` (never edit one that is already applied), apply it, run
Supabase's security advisor, and commit the file.
