# Jirani roadmap

## v0.1: Clickable prototype ✅
- Three roles: customer, shop, rider
- Basket per shop, checkout with landmark + GPS pin, M-Pesa till or cash
- Shop: accept/decline, assign own rider, Iko/Imeisha switch, edit prices
- Rider: deliveries list, call, map, picked up / delivered

## v0.2: Polished prototype + daily pass ✅
- App-quality design: home with categories, shop pages with product tiles, basket, checkout with rider tips
- Live order tracking with map, ETA, rider card and timeline
- Shop dashboard: orders board with packing checklist, inventory, own riders management
- Rider app: online switch, step-by-step delivery, earnings and tips
- **Daily pass** business model with sale guarantee (M-Pesa payment simulated). See BUSINESS_MODEL.md

## v0.3: Real map of Kenya ✅
- Real OpenStreetMap map (MapLibre + OpenFreeMap tiles), light and dark
- 17 real Eldoret estates; demo shops placed on real roads
- Drop-a-pin delivery address with GPS and street names
- Distances, ride times and routes measured along real roads (OSRM)
- Shops map on Home, shop location map, route on checkout, live tracking map, rider route + Google Maps navigation
- See MAPS.md for data sources and what to change before launch

## v0.3.1: Jirani Nipeleke rides prototype ✅
- Passenger app: drag-the-pin pickup, place search, fares for boda / tuk-tuk / car / van, request, live trip map, trip PIN, rating
- Driver app: daily pass by vehicle, online switch, trip offers, PIN to start, directions, earnings
- Same real map; own address nipeleke.gladtobuild.tech. See NIPELEKE.md

## v0.3.2: Marketplace rules from the spec ✅
- [x] Kenya settings in one place (`src/market.ts`); money in cents in the ledger and schema
- [x] Two shop plans: daily pass or 7% pay per sale; fees settled by M-Pesa from the shop app
- [x] Double-entry ledger for Jirani's own money (`src/ledger.ts`)
- [x] M-Pesa orders are paid only when the confirmation arrives; duplicate confirmations ignored
- [x] One order per checkout even on a double tap
- [x] Jirani pool riders when a shop's riders are busy, ranked by a weighted score
- [x] Database v2 (`supabase/migrations/`): countries, roles with scope, payments, ledger

## v0.4: Real backend (pilot-ready)
- [x] Agree on architecture with the team (see [ARCHITECTURE.md](ARCHITECTURE.md))
- [x] Supabase project `jirani` (free plan, Frankfurt) with tables, demo data and order functions ([BACKEND.md](BACKEND.md))
- [x] Row level security, first version (tested; Felix to review)
- [x] App reads the shop catalogue (shops, items, prices) live from the database
- [x] Phone number + code sign-in in the app (Supabase phone auth; switch on in the dashboard, see BACKEND.md)
- [x] Real orders in the database when signed in (cash for now)
- [ ] Move passes, fees, stock and open/closed from the phone to the database
- [x] Live order updates (realtime) so shop and rider see orders instantly
- [x] Customers pay the shop's own till and send the code; the shop confirms (no connection to M-Pesa)
- [ ] M-Pesa STK push + callback as a Supabase Edge Function (needs Daraja keys)
- [ ] SMS fallback: shop gets an SMS for every new order (not every mama mboga keeps data on)
- [ ] Shop onboarding: register shop, add items, invite own riders by phone
- [ ] Rider app shares live GPS; customer map follows the real boda (`rider_locations`)
- [ ] Delivery radius per shop and distance-based delivery fee
- [ ] Move routing and street lookups off the free community servers (see MAPS.md)
- [ ] Nipeleke: driver sign-up with document checks, live driver GPS, matching on the server

## v0.5: Payments
- [ ] Daily pass via M-Pesa STK push, refunds via B2C (or free next-day pass)
- [ ] M-Pesa STK push via Daraja (needs a Safaricom Paybill/Till and Daraja go-live approval, so start early)
- [ ] Payment confirmation shown automatically to the shop and rider

## Pilot plan
- 1 estate in Eldoret, 5–10 shops (mix of mama mboga + hardware + duka), their riders
- Measure: orders per day, time from order to delivery, repeat customers

## Ideas for later
- Swahili / English language switch
- Shop sales book (daily totals, what sold most)
- Rider earnings summary
- Ratings
