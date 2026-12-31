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
| `20261227220000_signup.sql` | Limits how fast new accounts can be made. |
| `20261231020000_real_shops.sql` | Anyone signed in can open their own shop; riders join with a one-time code; a shop can deliver by itself; refusals say why. Marks the made-up shops and riders as `demo`. |
| `20261231020100_hide_demo.sql` | Hides demo shops, items and riders from the app and refuses orders to them. Nothing is deleted. |
| `20261231060000_order_checks.sql` | `place_order` refuses an empty item list, no name or landmark, a pin outside Kenya and a silly tip, and allows 10 waiting orders per person. Live since 31 Dec 2026. |

### Access rules (first version, for Felix to review)

- Anyone can browse countries, shops and items.
- Shop owners and staff change only their own shop, items and riders.
- Shops and riders are added only through functions, never by a direct insert, so the phone can't choose who
  owns what: `open_shop` (the owner is the signed-in person; pay per sale; closed until they open it; up to 3),
  `add_rider` / `rider_code` / `remove_rider` (that shop's team only), `join_shop(code)` (one-time 8-character
  code, 7 days, 10 tries an hour).
- Customers see only their own orders; a rider sees only orders given to them; a stranger sees nothing.
- Nobody writes orders directly. Two functions do it and check every step:
  - `place_order(...)`: prices, names and totals come from the database, never from the phone; items must
    belong to that shop and be in stock; the shop must be open; the minimum order is checked; the same
    checkout key returns the same order (no double orders).
  - `set_order_status(order, status, rider)`: only the shop's team accepts (once M-Pesa is paid, or cash) and
    assigns: one of its riders, a checked pool rider, or nobody, which means the shop brings it. It can change
    this until pick-up. The rider given the order marks picked up and delivered; the shop's team can too (small
    shops, a dead phone), except for pool riders. The customer cancels only while the order is new; the shop
    until it is delivered. Delivering a pay-per-sale order books Jirani's 7% fee in the ledger. A refusal says why.
- **Paying the shop's till** (`20261231170000_till_payments.sql`). Jirani is not connected to M-Pesa and never holds money:
  - `set_shop_till(shop, till)`: only the owner (not staff); 5 to 7 digits; every change is logged. Empty = back to cash.
  - `place_order` with a till is `mpesa` + `pending` and copies the till onto the order; without a till it is cash.
  - `send_mpesa_code(order, code)`: the customer's code. It is a claim, not proof. One code works for one order, per shop and per till.
  - `till_payment(order, arrived)`: the shop looked in its own M-Pesa. Arrived = `paid` and accepted in one step; otherwise `failed`,
    and the customer can correct the code.
  - Cancelling an order that was, or may have been, paid sets `refund = 'due'`; `till_refund(order, sent)` closes it. The shop sends
    the money back itself.
  - The delivery fee and the tip come to the till too, so the shop pays the rider, outside the app. The app shows the amount.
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

## What the app uses today (31 Dec 2026)

- **Real side:** shops, items, riders, orders and fees all come from the database, live. Customers pay the shop's own
  M-Pesa till; a shop without a till takes cash. Shops pay per sale (the daily pass needs a connected M-Pesa). Fees are shown, not collected.
- **Demo side:** behind the Demo button, on the phone only. It has no database calls at all.
- Not signed in: people can browse real shops. Ordering, running a shop and riding ask them to sign in.

**Why Accept was refused on 30 Dec 2026:** the only shops were the made-up ones, with no owner, and the app let
anyone open the shop screen of any of them. The database rightly refused. Now the shop screen shows only shops the
signed-in person owns, and everyone can open their own.

### Tests

- `supabase/tests/run.sh` runs all migrations and the access-rule checks on a throwaway local Postgres
  (signed-out visitor, merchant, customer, rider, stranger; demo rows; every refusal).
- `e2e/phones/` runs the real app on several simulated phones against those same rules: an old phone that still
  has the demo saved, one person doing everything alone, three people, cancelling, no connection, and the demo.
- `e2e/phones/breaks.mjs` tries to break it: weak internet, wrong input, two phones at once, a shared phone.
  Neither has the live push of changes between phones, so that is only checked by the app asking again.

## Accounts: sign up and sign in

Two ways to sign in, both on the "Sign in or create an account" row:

- **Email and password (works today).** "Create an account" calls the `signup` Edge Function
  (`supabase/functions/signup`), which makes the account already confirmed, then the app signs
  in. No confirmation email is sent: Supabase's built-in mailer allows only a couple of emails
  an hour and rejected our test sign-ups, so email confirmation waits until we add our own mail
  sender. To limit abuse the function allows 5 new accounts an hour per network address and
  300 a day (`public.signup_allowed`, callable only by the server).
- **Phone and SMS code (off until switched on, see below).** Not needed to run a shop or ride any more.
  If Bill lists a shop first, with nobody as owner, its owner is still linked by confirming that phone number.

The service-role key is used only inside the Edge Function, on Supabase's servers. It is never
in the app or this repo.

## Demo rows in the database

The first Eldoret shops, their items and riders were made up. They are still there, marked `demo = true`, and the
access rules hide them. Undo for one shop: `update shops set demo = false where slug = 'shop-chebet';`

## Switching on phone sign-in (Supabase dashboard, one time)

Phone codes need settings only the dashboard can change:

1. Supabase › project **jirani** › Authentication › Sign In / Providers › **Phone** › enable.
2. Supabase asks for an SMS provider even for test numbers. For now a free **Twilio trial** account works;
   for launch pick the provider for Kenya (Twilio, Vonage, or Africa's Talking through an SMS hook).
3. In **Test phone numbers and OTPs**, add fixed codes for your own test numbers (no SMS is sent, no cost).

## Next steps

1. **Connected M-Pesa.** An Edge Function sends the STK push and receives the callback (Daraja sandbox first), so the shop no longer
   checks each payment by hand.
2. **Collecting the 7% fees and the daily pass** once M-Pesa works.
3. **Item photos** from the shop's phone, a password reset, and the rider's live position.
4. **Felix:** review the rules in the migrations, then run the spec's 12 critical scenarios.

## Changing the database

Write a new file in `supabase/migrations/` (never edit one that is already applied), apply it, run
Supabase's security advisor, and commit the file.
