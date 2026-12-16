# Jirani business model

## Daily pass for shops (no commission)

Shops pay **one flat fee per day** to be open on Jirani. Jirani takes **no commission** on sales.

| Shop type | Daily pass |
|---|---|
| Mama mboga, duka | KSh 150 |
| Butchery, gas & water, hardware | KSh 200 |

Prices live in one place: `src/pricing.ts`.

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
