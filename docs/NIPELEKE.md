# Jirani Nipeleke (rides)

**Demo only, and it says so on every screen.** https://nipeleke.gladtobuild.tech (also at `/nipeleke` on the Jirani site). Demo drivers, real map, nothing is charged.

*Nipeleke* is Swahili for "take me". It is the rides app next to Jirani shops: a passenger app and
a driver app for boda, tuk-tuk, car and van in Eldoret.

## The model
Drivers pay a **daily pass** priced by vehicle and **keep 100% of every fare**. No trip all day = pass refunded.
Passengers pay the driver directly (M-Pesa to the driver's number, or cash). Nipeleke never holds the money.

| Vehicle | Seats | Fare (base + per km of road, minimum) | Daily pass |
|---|---|---|---|
| 🏍️ Boda | 1 | KSh 50 + 25/km, min 70 | KSh 100 |
| 🛺 Tuk-tuk | 3 | KSh 80 + 35/km, min 100 | KSh 150 |
| 🚗 Car | 4 | KSh 150 + 55/km, min 250 | KSh 300 |
| 🚐 Van | 7 | KSh 250 + 80/km, min 400 | KSh 400 |

Fares round to KSh 10 and use the real road distance. All numbers are first guesses: test them with drivers
at the stage before launch (`src/nipeleke/data.ts`).

## Passenger
1. Drag the map so the pin sits where you are (or tap the locate button). The street name appears at the top.
2. "Where to?": popular Eldoret places, estates, or search any place on the map (OpenStreetMap).
3. Pick a ride: each vehicle shows the fare and how far the nearest free driver is. Pay by M-Pesa or cash.
4. The nearest online driver of that type gets the request. If they decline, it goes to the next one.
5. Follow the driver on the map. A **4-digit trip PIN** is shown: the driver must enter it to start the trip.
6. On the trip: arrival time, share trip, emergency (999). At the end: pay the driver and rate them.

## Driver
1. Pick a demo driver (in the real app: phone sign-in plus NTSA, licence and vehicle checks).
2. Pay today's pass (M-Pesa STK push, simulated) to go online.
3. Get a trip offer with fare, pickup distance and payment type. Accept or decline.
4. Google Maps directions to the pickup, "I've arrived", enter the passenger's PIN, directions to the drop-off, "End trip".
5. Today's earnings, trips and rating on the dashboard.

## Try it
- One tab as passenger, another tab as driver: they share the same demo data on this phone.
- 27 demo drivers across town and the estates. Free drivers cruise slowly along real roads, like on a real ride app.
- Demo drivers answer on their own after a few seconds. About 1 in 5 is busy and declines, so the request moves to the next driver.
- Time runs 8× faster during a trip so it plays out in a minute or two.
- Driver tab: "Demo: send me a trip request" creates a passenger near you.

## What is real and what is demo
Real: the map, roads, place names, search, routes, distances and times (OpenStreetMap, OSRM, Nominatim; see MAPS.md).
Demo: drivers (names, phones, plates), passengers, payments, and the movement of the vehicle along the real route.

## Before launch
- Licensing: ride-hailing platforms are regulated by NTSA in Kenya. Check the current rules with a lawyer.
- Driver checks: ID, driving licence, PSV badge where required, insurance, vehicle inspection.
- Live driver GPS from the driver's phone, and matching on the server (not in the browser).
- Safety: SOS that shares the live trip with a contact, trip recording, ratings both ways.
- Payments: daily pass via M-Pesa STK push and refunds via B2C (shared with Jirani shops).
- Accounts: one sign-in for Jirani shops and Nipeleke rides.

## Code
```
nipeleke.html            second entry page (Vite multi-page build)
src/nipeleke/
  data.ts                vehicles, fares, passes, real Eldoret places, demo drivers
  store.tsx              demo ride store + simulation (localStorage, synced across tabs)
  cruise.ts              free drivers drive around on real roads (same in every tab, nothing saved)
  rideMaps.tsx           pickup map (drag under the pin) and trip map (routes, moving vehicle)
  Passenger.tsx          home, search, choose ride, ride in progress, rating, menu
  Driver.tsx             pick driver, dashboard, daily pass, offer, current trip
  App.tsx, main.tsx      welcome and role picker
  nipeleke.css           styles on top of the Jirani design kit
vercel.json              nipeleke.gladtobuild.tech → /nipeleke (serves nipeleke.html)
```
It shares the map engine, geo helpers and design kit with Jirani. It can move to its own repo later
if the team prefers (see BUSINESS_MODEL.md).
