# Architecture: what we took from the marketplace spec

Felix sent a full technical specification for a multi-country African marketplace
("Marketplace platform — full technical product specification v1.0"). The founders decided:

- **We launch in Kenya** (Eldoret first), not Ghana or Nigeria.
- **Shops choose how they pay Jirani:** the daily pass or pay-per-sale. Both are live in the demo.
- **We keep Jirani as it is** and adopt the spec's rules that matter now, so the real backend
  can grow into the full spec without a rebuild.

## Adopted now (in the demo and in the database, `supabase/migrations/`)

| Idea from the spec | Where it lives | What it does |
|---|---|---|
| Country settings, not hard-coded rules | `src/market.ts`, `countries` table | Currency, minor units, timezone, phone format, pass prices, commission rate. Kenya is the only entry. |
| Money as whole numbers of cents | `src/ledger.ts`, `*_minor bigint` columns | No decimals for money. M-Pesa moves whole shillings, so fees are rounded to the shilling. |
| Two ways for a shop to pay | `src/market.ts`, `Shop.plan`, shop "How you pay Jirani" sheet | **Daily pass** (KSh 150–200, refunded if no sale) or **pay per sale** (7% of goods, no daily fee). The app shows where the daily pass becomes cheaper (about KSh 2,150 of sales a day). |
| Double-entry ledger | `src/ledger.ts`, `ledger_transactions` / `ledger_entries` | Jirani's own money: passes paid, earned or refunded; per-sale fees owed and paid. Every transaction balances; the database checks it at commit. The same event is never booked twice. |
| Payment state, set by the shop (later by the callback) | `Order.paymentStatus`, `payments`, `payment_events` | Till orders are `pending` until the shop sees the money in its own M-Pesa, then `paid`. The code the customer types is only a claim. The shop can't accept an unpaid M-Pesa order. A callback that arrives twice is ignored. Cash is `cash_due` until delivered. Cancelling a paid order marks the money as owed back until the shop says it sent it. |
| One order per checkout, even on a double tap | `NewOrder.idempotencyKey`, `orders.idempotency_key unique` | Tapping "Place order" twice makes one order. |
| Snapshots on the order | `OrderLine`, `orders` columns | Item names, prices and the address are copied when the order is placed (this was already true). |
| Shop rider first, then a shared pool | `src/dispatch.ts`, `riders.kind` | When none of the shop's riders is free, the shop can send the order with the best-ranked **Jirani pool** rider. Ranking: proximity 35%, ETA 25%, workload 15%, vehicle 15%, rating 10% (weights to tune with real trips). |
| Roles with a scope | `user_roles` table | One person can be a customer, own a shop and ride for another shop. Ready for Felix's row-level-security work. |
| Order history, audit log | `order_events`, `audit_logs` | Who changed what, and when. |

Customers still pay **the shop directly** (its own till, or cash). Jirani never holds customers'
money, which is what the spec recommends ("must not operate an unlicensed customer-funds holding or wallet system").

## Deferred (in the spec, not needed for a one-estate pilot)

- Several countries live, several currencies, exchange rates.
- One basket across several shops, split into one order per shop.
- Product variants, stock counts and stock reservations (shops use "iko / imeisha" for now).
- Service bookings (salons, fundis), promotions, loyalty.
- Separate web dashboards in Next.js, React Native apps, NestJS, Redis, OpenSearch, AWS.
  For the pilot we stay on Supabase + the installable web app (see LAUNCH_PLAN.md), and
  move pieces out only when load or features need it.
- Automatic offers that expire and pass to the next rider (the shop picks the pool rider by hand for now).
- Proof-of-delivery photos, fraud monitoring, full reconciliation reports.

## Open points

- **M-Pesa prompt to the shop's own till.** Today the customer pays the till by hand and the
  shop confirms. An automatic prompt needs either each shop's own Daraja credentials, or a payment company
  that collects for many shops and pays them out (split settlement). Decide with the payment company.
- **Collecting pay-per-sale fees.** For now the shop settles its fees with an M-Pesa prompt from the
  app. With split settlement later, the fee can be taken automatically from each payment.
- **Row level security policies** (Felix to review): first version is live, see [BACKEND.md](BACKEND.md).
- **The spec's 12 critical scenarios** (two buyers for the last item, duplicate webhook, payment
  succeeds but the phone loses signal, rider goes offline mid-delivery, and so on) become the test
  list for the real backend.
