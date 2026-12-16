# Jirani business model

Each shop chooses **one of two plans** and can switch any time:

| Plan | What the shop pays | Best for |
|---|---|---|
| **Daily pass** | KSh 150–200 a day, refunded if no sale that day | Shops selling more than about KSh 2,150 a day |
| **Pay per sale** | 7% of the goods on each delivered order (not delivery fees or tips). No daily fee | New or quiet shops |

The app shows the break-even point to the shop. Rates live in `src/market.ts`
(Kenya settings); the full reasoning is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Plan 1: daily pass (no commission)

Shops pay **one flat fee per day** to be open on Jirani. Jirani takes **no commission** on sales.

| Shop type | Daily pass |
|---|---|
| Mama mboga, duka | KSh 150 |
| Butchery, gas & water, hardware | KSh 200 |

Prices live in one place: `src/market.ts`.

### Sale guarantee
If a shop pays for the day and makes **no delivered sale**, the pass is **refunded** to the
shop's M-Pesa after midnight.

### Why this beats commission apps for small shops
- Mama mboga margins are thin. A 15–30% commission kills them; a flat KSh 150 doesn't.
- One sale of KSh 300+ already covers the pass. Everything after that is 100% the shop's.
- The guarantee removes the fear of "what if nobody orders?"
- Customers pay the shop directly (till or cash), so Jirani never holds the shop's money.

### How the money flows
| Who pays | Goes to |
|---|---|
| Shop → daily pass | Jirani |
| Customer → items | Shop (M-Pesa till or cash) |
| Customer → delivery fee + tip | The shop's rider |

### Rules to decide before launch (to prevent abuse of the guarantee)
- [ ] A refund only applies if the shop stayed **open for at least X hours** (suggest 6).
- [ ] At least **N items in stock** while open (suggest 5), so a shop can't open empty to farm refunds.
- [ ] A refund only applies if the shop **didn't decline** orders that day.
- [ ] Limit of refunds per month per shop (e.g. 4), so it stays a safety net, not a free ride.
- [ ] Refund as M-Pesa (needs Daraja **B2C** approval) or as a **free pass tomorrow** (cheaper and simpler to start).

### Payments to build (needs Safaricom Daraja)
1. **STK push** (Lipa na M-Pesa Online): shop pays the pass from the app. Currently simulated in the prototype.
2. **B2C**: automatic refunds. Alternative for the pilot: give a free next-day pass instead of cash.

## Plan 2: pay per sale

- **7% of the goods total** of each **delivered** order. Delivery fees and tips stay with the rider.
- No sale, no fee. Cancelled orders cost nothing.
- Fees are recorded in Jirani's ledger as the shop's balance. In the pilot the shop settles it from
  the app with an M-Pesa prompt (daily or weekly; to decide). Later, a payment company can take the
  fee automatically from each payment (split settlement).
- A shop can switch plans any time. Moving to the daily pass closes the shop until today's pass is paid.

Example: a duka sells KSh 1,000 of goods today → fee KSh 70 (vs KSh 150 for the pass). At about
KSh 2,150 a day the two cost the same; above that the pass is cheaper.

### Rules to decide before launch
- [ ] When fees must be settled (end of day, end of week) and what happens if a shop doesn't pay (pause new orders?).
- [ ] Minimum fee per order (e.g. KSh 5) so tiny orders still cover SMS costs?
- [ ] Should the pass refund (sale guarantee) and the 7% be the same for every category?

## Jirani pool riders

When none of a shop's own riders is free, the shop can send the order with a **Jirani pool rider**:
an independent, checked boda rider near the shop (ranked by distance, time, workload and rating).
The pool rider gets the delivery fee and the tip, the same as a shop rider. Later this pool can be
the Nipeleke boda drivers.

### Rough numbers (illustration, not a forecast)
100 shops × KSh 150 × 26 days ≈ **KSh 390,000 / month** before refunds.
If 20% of passes are refunded: ≈ KSh 312,000.

---

## Jirani Nipeleke (rides)

Same model for transport: **drivers pay a daily pass instead of commission**, priced by vehicle.

| Vehicle | Suggested daily pass (to validate) |
|---|---|
| Boda boda | KSh 100 |
| Tuk-tuk | KSh 150 |
| Car (taxi) | KSh 300 |
| Van / pickup | KSh 400 |

Drivers keep 100% of fares; passengers pay them directly. Fares and the full flow are in [NIPELEKE.md](NIPELEKE.md).

The prototype is a **second app in this repo** (`nipeleke.html`, its own address) that shares the map, design
kit, and later accounts, M-Pesa and the daily pass/guarantee engine with Jirani. It can move to its own repo
if the team prefers.
Ride-hailing in Kenya is regulated by NTSA, so check the current rules for ride-hailing
platforms and driver/vehicle licensing with a lawyer before launch.
