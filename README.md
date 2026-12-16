# Jirani

**Your neighbourhood shops, delivered by their own boda.**

**Live preview:** https://jirani.gladtobuild.tech (sample data, nothing is charged). Pushes to `main` deploy automatically on Vercel under Glad To Build.

**Going live in Kenya:** see [docs/LAUNCH_PLAN.md](docs/LAUNCH_PLAN.md).

**Also here: Jirani Nipeleke**, the rides app (boda, tuk-tuk, car, van): https://nipeleke.gladtobuild.tech. See [docs/NIPELEKE.md](docs/NIPELEKE.md).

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

## Business model
Shops pay a **daily pass** (KSh 150–200) instead of a commission. No sale that day = refund. See [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md).

Product photos are real photos from Wikimedia Commons under free licences; credits are in [docs/PHOTO_CREDITS.md](docs/PHOTO_CREDITS.md).

The map is a **real map of Eldoret** from OpenStreetMap: real estates, roads, routes and distances (shops and riders are sample data). See [docs/MAPS.md](docs/MAPS.md).

## Current status: v0.2 polished prototype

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
  types.ts              data model (Shop, Item, Rider, Order, DayPass)
  store.tsx             demo data store; the ONLY file to replace when we add a backend
  geo.ts                real Eldoret estates, road routes, distances, street names (OpenStreetMap)
  pricing.ts            daily pass prices and guarantee rules
  data/seed.ts          demo Eldoret shops, items, riders
  App.tsx               welcome screen + role picker
  ui/                   design kit: icons, sheets, toasts, steppers, shop covers, real maps (maps.tsx)
  screens/customer/     home, shop, search, basket, checkout, tracking, orders, account
  screens/shop/         orders board, items, riders, daily pass
  screens/rider/        deliveries, online switch, earnings
  nipeleke/             Jirani Nipeleke rides app (passenger + driver), entry nipeleke.html
supabase/schema.sql   first database draft (not wired up yet)
docs/                 roadmap and how we work together
```

Stack: React + TypeScript + Vite, built as an installable web app (PWA) so it works on
cheap Android phones without the Play Store. The structure is deliberately small, so we
can reshape it once the team agrees on the final architecture.

See [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).
