# From demo to a real launch in Kenya

What it takes to turn the Jirani and Nipeleke demos into real apps people use in Eldoret, with
Trevon working remotely and **Bill on the ground** in Kenya. Costs and rules change: treat numbers
here as estimates and confirm each step with the office or company involved.

**Recommendation in one line:** launch **Jirani shops first** in one estate, and prepare Nipeleke
rides in the background. Ride-hailing has much heavier rules (NTSA) and needs a lawyer.

---

## 1. What we have vs what a real app needs

| | Now (demo) | Real app |
|---|---|---|
| Data | Lives on one phone (`localStorage`) | Shared database online (Supabase), everyone sees the same orders |
| Sign-in | Pick a role | Phone number + SMS code (OTP) |
| Shops, riders, drivers | Made up | Real people who sign up and are checked |
| Payments | Simulated | M-Pesa: daily pass by STK push, refunds, payment confirmations |
| Order updates | Simulated | Live (realtime) + SMS to shops |
| Rider/driver location | Simulated along the route | Real GPS from the rider's phone |
| Apps | One website with roles | Separate apps per user (below) |
| Map, routes, place search | **Already real** | Same, moved off free community servers when traffic grows |

## 2. The apps

**Test app before the public launch:** an Android test build is made automatically on every change
(see [ANDROID.md](ANDROID.md)). Trevon, Felix, Bill and pilot shops can install it privately long
before anything goes on the Play Store.

One codebase, several apps. Each user only installs what they need.

| App | Who | First version |
|---|---|---|
| **Jirani** | Customers | Web app (PWA, "Add to home screen"), then Play Store |
| **Jirani Duka** | Shop owners | Android app (Play Store) |
| **Jirani Rider** | Shops' boda riders | Android app (needs background GPS) |
| **Nipeleke** | Passengers | Later, after legal approval |
| **Nipeleke Driver** | Boda, tuk-tuk, car, van drivers | Later, after legal approval |
| Admin panel | Us (Trevon, Bill) | Web page: approve shops, refunds, support |

- **Android first.** Most phones in Kenya are Android. Google Play developer account: one-time US$25.
- **iPhone later.** Apple developer account: US$99/year, and review is stricter.
- We wrap the same code as Android/iOS apps with Capacitor, so we don't rewrite anything.
- Customers can use the web app from day one with no download, which also works on cheap phones.

## 3. Company and paperwork (start now: some steps take weeks)

Bill can do the in-person steps. Trevon can do most eCitizen steps online.

| Step | Where | Who | Notes |
|---|---|---|---|
| Founders' agreement | Lawyer | All founders | Who owns what %, roles, what happens if someone leaves, and that the code/brand belongs to the company. Do this **first**. |
| Register a private limited company | eCitizen → Business Registration Service | Trevon (online) + Bill | Check the name "Jirani" is free; have a backup name. |
| Company KRA PIN | iTax | Trevon/Bill | Needed for bank, M-Pesa and permits. |
| Business bank account | Any bank (e.g. Equity, KCB, Co-op) | Bill | Needed for M-Pesa settlement. |
| Uasin Gishu County business permit | County offices / county e-services | Bill | Single business permit for operating in Eldoret. |
| Data protection registration | Office of the Data Protection Commissioner (ODPC) | Trevon (online) | We collect names, phones and locations, so we very likely must register and publish a privacy policy. |
| Trademark "Jirani" and "Nipeleke" | Kenya Industrial Property Institute (KIPI) | Lawyer | Protects the brand. Check the names first. |
| Terms of use + privacy policy | Lawyer | Trevon | Needed for the app stores too. |

## 4. Payments (M-Pesa)

What we need money for:
1. **Shops and drivers pay the daily pass** (KSh 100–400) by M-Pesa STK push, or **pay-per-sale shops settle their 7% fees** the same way.
2. **Refunds** when a shop has no sale (or a driver no trip) that day.
3. Customers pay shops **directly** (shop's own till or cash), so Jirani never holds customers' money. This keeps us simpler legally.

Two ways to get there:
- **Direct with Safaricom (Daraja API):** get a **Paybill** for the company → apply for Daraja **go-live**
  for STK push. Refunds (B2C) need a separate B2C account and more paperwork. Cheapest per
  transaction, slowest to set up (weeks).
- **Through a payment company** (e.g. Paystack, Pesapal, IntaSend, Flutterwave): faster setup,
  they handle M-Pesa for us, small fee per payment. Good for the pilot.

**Pilot shortcut:** refund manually (Bill sends M-Pesa back at the end of the day) until there are
enough shops to automate. Or give a free next-day pass instead of cash refunds.

## 5. Building the real backend (Trevon and Felix, remotely)

Already planned in `ROADMAP.md` (v0.4 and v0.5). In order:
1. ~~Agree the architecture~~ Done: see [ARCHITECTURE.md](ARCHITECTURE.md). Felix also leads security (sign-in, roles, row level security).
2. **Database + sign-in** on Supabase: phone number + SMS code. SMS through Africa's Talking (Kenyan, cheap, local sender ID).
3. **Shop sign-up**: shop details, location pin, items, prices, photos, invite riders by phone.
4. **Real orders** with live updates for customer, shop and rider; SMS to the shop for every new order.
5. **Rider GPS** from the Rider app, shown on the customer's map.
6. **Daily pass with M-Pesa** (STK push) + refund handling.
7. **Admin panel** for Bill: approve shops, see orders, handle complaints and refunds.
8. **Android apps** in the Play Store (internal testing first, then public).

Rough time: 2–3 months of steady work for the Jirani pilot. Running costs at pilot size are small:
Supabase (free → ~US$25/month), SMS (around a shilling each), hosting (already on Vercel), domain (already ours).

## 6. Bill's job on the ground

**Before launch**
- Pick **one estate** for the pilot (e.g. Elgon View or Kapsoya) and walk it.
- Sign up **5–10 shops**: mix of mama mboga, butchery, duka, gas, hardware. Each with at least one trusted rider.
- Take **real photos** of each shop and its main items (replaces the Wikimedia photos).
- Collect real prices, opening hours, M-Pesa till numbers, and the shop's exact location.
- Test the apps on real cheap Android phones with the shop owners; note what confuses them.
- Do the in-person paperwork above.

**At launch**
- Flyers / posters at the shops and estate gates, estate WhatsApp groups, a few church/chama announcements.
- A launch offer: e.g. free delivery for the first week, or the first week of daily passes free for shops.
- Be the **support line** (WhatsApp Business number) for shops, riders and customers.

**After launch (weekly)**
- Visit shops, collect feedback, fix problems fast.
- Track: orders per day, delivery time, repeat customers, how many shops renew the pass.

## 7. Nipeleke rides: what's different

Ride-hailing apps in Kenya are regulated by **NTSA** (digital hailing platform regulations). Before
real rides, with a lawyer, confirm:
- The platform licence NTSA requires, and any local ownership or office requirements.
- Driver requirements: driving licence, PSV badge/licence, good conduct certificate, insurance (incl. passenger cover).
- Vehicle requirements: inspection, PSV insurance; boda boda rules (helmets, reflective jackets, county registration).
- How our **daily pass instead of commission** model fits the rules on what platforms can charge drivers.

Until then, keep Nipeleke as the demo for pitching, and reuse what Jirani builds (sign-in, M-Pesa,
daily pass, GPS, admin) so Nipeleke is quick to launch once it's legal.

## 8. Order of work (suggested)

| When | Trevon (remote) | Bill (Kenya) | Felix (remote) |
|---|---|---|---|
| Month 1 | Founders' agreement; company + KRA PIN online; start backend | Visit estates, list candidate shops, talk to shop owners | Database rules (row level security), sign-in review |
| Month 2 | Sign-in, shop sign-up, real orders | Bank account, county permit, Paybill / payment company | Backend + security review |
| Month 3 | M-Pesa pass, rider GPS, admin panel, Android test apps | Sign 5–10 shops + riders, photos, test on phones | Testing, app store listings |
| Month 4 | Fixes from testing | **Soft launch in one estate** | Monitor, analytics |
| Later | Second estate; Nipeleke legal + build | Grow shops; recruit drivers when legal | Scale-up planning |

## 9. Decisions we need from the founders

Decided (December 2026): **launch in Kenya**; shops choose **daily pass or pay per sale**;
keep Jirani and adopt the useful rules from Felix's marketplace spec (see [ARCHITECTURE.md](ARCHITECTURE.md)).

- [ ] Which estate for the pilot?
- [ ] Company name, ownership split, roles (founders' agreement)
- [ ] M-Pesa: direct Daraja or a payment company for the pilot?
- [ ] Daily pass price and the 7% pay-per-sale rate for the pilot (or free for the first weeks?)
- [ ] Payment company that can prompt customers to pay each shop's till (split settlement)
- [ ] Who is the support contact, and on which number?
- [ ] Budget for the first 6 months (registration, legal, SMS, app stores, flyers, launch offers)
