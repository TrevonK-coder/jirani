# Maps in Jirani

Jirani uses a real map of Kenya built on **OpenStreetMap**, the free, open world map
(the same base data many apps in Kenya use). No API key, no card on file, no bill.

## What is real and what is demo

| Real | Demo (sample) |
| --- | --- |
| The map itself: Eldoret streets, buildings, estates, roads | Shop names, phones, tills, items, riders |
| 17 Eldoret estate locations (OpenStreetMap `place=suburb` points) | The rider's moving position (simulated along the real route from the ride time) |
| Shop positions: real points on real roads in their estate | |
| Distance and ride time: measured along real roads | |
| Delivery routes drawn on the map: the real road path | |
| Street names for the customer's pin (e.g. "Elgon View Drive, Elgon View") | |
| Customer GPS ("My location") | |
| Rider turn-by-turn: opens Google Maps directions | |

## Where it shows up

- **Home:** "Map" button shows every shop as a pin around you; tap a pin to open the shop.
- **Delivery address:** drag the map so the pin sits on your gate, or tap "My location".
  The estate is picked automatically from the pin. GPS outside Eldoret is ignored (pilot area).
- **Shop page:** small map of where the shop is, opens in Google Maps.
- **Checkout:** the road route from the shop to your gate, distance and arrival time.
- **Order tracking:** full map with the route, the shop, your gate and the boda moving.
- **Rider app:** route for each delivery plus "To shop" / "To customer" buttons that open
  Google Maps navigation.
- **Directions:** every "Directions" / "Open in maps" button lets the rider or driver pick Google Maps or
  Apple Maps (Apple Maps is listed first on iPhones).
- **Interactive maps:** tap a shop, stop, rider or car on a map to see what it is; after you move a trip map
  yourself, a "Re-centre" button puts the view back. Drivers can make their map bigger.
- **Nipeleke (rides):** full-screen map to set the pickup, place search (Nominatim), road route and fare
  for each vehicle, the driver's approach and the trip on the map, driver directions. See NIPELEKE.md.

## Services used

| What | Service | Notes |
| --- | --- | --- |
| Map drawing | [MapLibre GL JS](https://maplibre.org) (open source) | Loaded only when a map is on screen (~275 KB gzipped) |
| Map tiles | [OpenFreeMap](https://openfreemap.org) | Free, no key, no request limit. Light style `liberty`, dark style `dark` |
| Road routes, distance, ride time | [OSRM](https://project-osrm.org) public server | **Demo server, fair use only.** Replace before launch |
| Street names | [Nominatim](https://nominatim.org) | **Max ~1 request/second, fair use only.** Replace before launch |

All data © OpenStreetMap contributors (ODbL). The credit is shown on every map (the ⓘ button).

Every lookup falls back to straight-line maths if a service is down, so the app keeps
working; routes then show as a dashed line and say "(estimate)". Results are cached
on the phone (`jirani-geo-v1` in localStorage).

## Before launch (when real customers use it)

The two OpenStreetMap community servers (OSRM, Nominatim) are fine for a preview but not
for a live app. Options, cheapest first:

1. **Self-host** OSRM + Nominatim with only the Kenya extract (small: Kenya is ~300 MB of
   OSM data). One small VPS, roughly $10–20/month. Most control, no per-request bill.
2. **Hosted OpenStreetMap APIs** (e.g. Stadia Maps, MapTiler, Geoapify): free tiers cover
   a pilot, then pay per use.
3. **Google Maps Platform**: best-known brand, but needs a billing account and costs
   per map load/route once past the free credit. Riders already get Google Maps through
   the "To shop / To customer" buttons, which costs Jirani nothing.

Swapping is contained: all routing and address calls live in `src/geo.ts`, all map
drawing in `src/ui/maps.tsx`.

## Live rider GPS (needs the backend)

Today the boda's position is simulated along the real road route. With the backend
(v0.4), the rider app sends its GPS every few seconds to the `rider_locations` table
(`supabase/migrations/`) and the customer's tracking map follows it in real time.
