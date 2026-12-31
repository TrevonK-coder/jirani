# Jirani

**Your neighbourhood shops, delivered by their own boda.**

**Live:** https://jirani.gladtobuild.tech. Real shops and real orders (paid to the shop's own M-Pesa till, or in cash when a shop has no till). The **Demo** button on the first screen opens made-up shops for showing people. Pushes to `main` deploy automatically on Vercel under Glad To Build.

**Going live in Kenya:** see [docs/LAUNCH_PLAN.md](docs/LAUNCH_PLAN.md).

**Also here: Jirani Nipeleke**, the rides app (boda, tuk-tuk, car, van), still only a demo with made-up drivers: https://nipeleke.gladtobuild.tech. See [docs/NIPELEKE.md](docs/NIPELEKE.md).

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
Each shop chooses how it pays Jirani: a **daily pass** (KSh 150–200, refunded if no sale that day) or **pay per sale** (7% of the goods on delivered orders). Customers always pay the shop directly. See [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Product photos are real photos from Wikimedia Commons under free licences; credits are in [docs/PHOTO_CREDITS.md](docs/PHOTO_CREDITS.md).

The map is a **real map of Eldoret** from OpenStreetMap: real estates, roads, routes and distances. See [docs/MAPS.md](docs/MAPS.md).

## Current status: v0.4 pilot

Two separate sides, never mixed:

- **Real** (what opens): shops, items, riders and orders in the database. One account (email and password) can
  order, run a shop and ride. Nothing made up is shown; with no shops or no connection it says so.
- **Demo** (the Demo button): made-up shops, riders, orders and M-Pesa, kept in this phone's `localStorage`
  under a yellow DEMO strip. It never reads or writes the database. "Reset demo" is in the demo's Account tab.

**A merchant, first time:** sign up → *I run a shop* → set up the shop → add an item → *Open my shop now*.
Orders then show under Orders with **Accept**. They can bring an order themselves, or add a rider.

**A rider, first time:** the shop adds them in Riders and gets a code → the rider signs up → *I'm a boda rider* → types the code.

## Android test app

A private Android test build (APK) is made on GitHub after every change. See [docs/ANDROID.md](docs/ANDROID.md).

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
  mode.tsx              real or demo side; each has its own store
  store.tsx             what screens can use (Store), and the demo version of it (localStorage only)
  realStore.tsx         the real version: shops, riders, orders and fees from Supabase
  lib/supabase.ts       Supabase client and catalogue fetch (publishable key only)
  lib/live.ts           sign-in and every real read and write (orders, shops, items, riders)
  geo.ts                real Eldoret estates, road routes, distances, street names (OpenStreetMap)
  market.ts             Kenya settings: currency, phone format, pass prices, commission rate
  pricing.ts            daily pass guarantee rules
  ledger.ts             Jirani's double-entry books (passes, refunds, pay-per-sale fees)
  dispatch.ts           shop riders first, then the ranked Jirani rider pool
  data/seed.ts          demo Eldoret shops, items, riders
  App.tsx               welcome screen + role picker
  ui/                   design kit: icons, sheets, toasts, steppers, shop covers, real maps (maps.tsx)
  screens/customer/     home, shop, search, basket, checkout, tracking, orders, account
  screens/shop/         open a shop, orders board, items, riders, daily pass
  screens/rider/        deliveries, online switch, earnings
  nipeleke/             Jirani Nipeleke rides app (passenger + driver), entry nipeleke.html
supabase/migrations/  database: tables, access rules + functions (see docs/BACKEND.md)
supabase/tests/       access-rule checks on a throwaway local Postgres (run.sh)
e2e/phones/           several simulated phones on the real app and the real rules (see its README)
android/              Android app shell (Capacitor); built by .github/workflows/android.yml
docs/                 roadmap and how we work together
```

Stack: React + TypeScript + Vite, built as an installable web app (PWA) so it works on
cheap Android phones without the Play Store. The structure is deliberately small, so we
can reshape it once the team agrees on the final architecture.

See [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).
