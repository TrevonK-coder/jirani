# Jirani

**Your neighbourhood shops, delivered by their own boda.**

Jirani puts local shops (mama mboga, hardware, the estate duka) online, so people
living deep inside big estates (starting with Eldoret) can order without walking
2 km. Each shop has **its own trusted rider(s)**, so deliveries come from someone the
shop already knows.

## Who uses it

| Role | What they do |
|---|---|
| 🛒 **Customer (mteja)** | Finds shops nearby, fills a basket, gives a landmark + optional GPS pin, pays by M-Pesa till or cash on delivery, tracks the order. |
| 🏪 **Shop (duka)** | Accepts or declines orders, gives each order to one of *their own* riders, flips items between **Iko / Imeisha**, and updates prices daily. |
| 🏍️ **Rider (boda)** | Sees deliveries assigned by their shop, calls the customer, opens the map pin, and marks the order picked up or delivered. |

Order flow: `placed → accepted → assigned → picked_up → delivered` (or `cancelled`).

## Current status: v0.1 clickable prototype

- Runs fully in the browser. Data is stored in `localStorage` on the phone (demo data only, no server yet).
- Open it in two browser tabs (one as customer, one as shop) and they stay in sync.
- "Reset demo data" on the welcome screen starts over.

## Run it

```bash
npm install
npm run dev        # open the printed URL; use the browser's phone view
npm run build      # production build in dist/
```

## Code map

```
src/
  types.ts            data model (Shop, Item, Rider, Order)
  store.tsx           demo data store; the ONLY file to replace when we add a backend
  data/seed.ts        demo Eldoret shops, items, riders
  App.tsx             role picker (customer / shop / rider)
  screens/
    CustomerApp.tsx   shops → shop → checkout → order tracking
    ShopApp.tsx       orders inbox, accept, assign rider, items Iko/Imeisha, prices
    RiderApp.tsx      my deliveries, call, map, picked up / delivered
    common.tsx        shared bits (top bar, status steps, order summary)
supabase/schema.sql   first database draft (not wired up yet)
docs/                 roadmap and how we work together
```

Stack: React + TypeScript + Vite, built as an installable web app (PWA) so it works on
cheap Android phones without the Play Store. The structure is deliberately small, so we
can reshape it once the team agrees on the final architecture.

See [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).
