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
| `20261216230000_link_accounts.sql` | Signing in with the phone number a shop or rider was registered with makes you that shop's owner or that rider (only after the code is confirmed, never taking over a linked row). Shops can see working pool riders. |
| `20261216230100_order_note.sql` | The customer's note for the shop is saved with the order. |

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

- **Shops, items and prices** come from the database when online (demo data when offline).
- **Not signed in:** the demo, exactly as before. Orders stay on the phone.
- **Signed in with a phone number** ("Sign in with your phone" on the welcome screen or in Account):
  orders are real. Checkout calls `place_order`; the shop and rider screens call `set_order_status`;
  every phone updates live (Supabase Realtime). Real orders are **cash only** until M-Pesa is connected.
  The tracking screen shows "Real order" instead of the demo "Next step" button.
- A shop owner signs in with the number their shop was registered with, a rider with theirs, and then
  picks their shop or rider name in the app as before. The database only lets them act on their own.

Tested 16 Dec 2026 with three signed-in phones (customer, Chebet's shop, rider Juma) on temporary test
accounts, removed afterwards: the order reached the shop and the rider live, went placed › accepted ›
assigned › picked up › delivered, cash was marked paid, the 7% fee was booked, a double tap made one order.

## Accounts: sign up and sign in

Two ways to sign in, both on the "Sign in or create an account" row:

- **Email and password (works today).** "Create an account" calls the `signup` Edge Function
  (`supabase/functions/signup`), which makes the account already confirmed, then the app signs
  in. No confirmation email is sent: Supabase's built-in mailer allows only a couple of emails
  an hour and rejected our test sign-ups, so email confirmation waits until we add our own mail
  sender. To limit abuse the function allows 5 new accounts an hour per network address and
  300 a day (`public.signup_allowed`, callable only by the server).
- **Phone and SMS code (off until switched on, see below).** Shop owners and riders need this
  one, because their shop or rider profile is linked by phone number.

The service-role key is used only inside the Edge Function, on Supabase's servers. It is never
in the app or this repo.

## The database is the list of shops

When the app is online it shows exactly the shops and items in the database. A shop deleted
there disappears from the app (its items and riders go with it). Tested on 27 Dec 2026 by
deleting `shop-kiprop` (Kiprop Hardware): the app went from 6 shops to 5. To bring it back,
re-run its rows from `supabase/migrations/20261216210200_seed.sql`.

## Switching on phone sign-in (Supabase dashboard, one time)

Phone codes need settings only the dashboard can change:

1. Supabase › project **jirani** › Authentication › Sign In / Providers › **Phone** › enable.
2. Supabase asks for an SMS provider even for test numbers. For now a free **Twilio trial** account works;
   for launch pick the provider for Kenya (Twilio, Vonage, or Africa's Talking through an SMS hook).
3. In **Test phone numbers and OTPs**, add fixed codes (no SMS is sent, no cost), for example:
   `254700000101=123456, 254712000003=123456, 254722000014=123456`
   (a customer, Chebet's shop, and Juma who rides for Chebet; the shop and rider numbers are the demo ones).
4. Sign in on three phones with those numbers and the code `123456`.

## Next steps

1. **M-Pesa.** An Edge Function sends the STK push and receives the callback (Daraja sandbox first).
2. **Shop and item changes in the database:** open/closed, stock, prices and new riders from the shop app.
3. **Daily pass and fee payments** in the database (they still live on the phone).
4. **Felix:** review the rules in the migrations, then run the spec's 12 critical scenarios.

## Changing the database

Write a new file in `supabase/migrations/` (never edit one that is already applied), apply it, run
Supabase's security advisor, and commit the file.
