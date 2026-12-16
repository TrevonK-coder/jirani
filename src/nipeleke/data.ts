// Jirani Nipeleke: rides in Eldoret. Vehicles, fares, daily passes, real places, demo drivers.
// Place and driver positions are real points in Eldoret (OpenStreetMap). Driver names,
// phones and plates are made up. Fares and pass prices are first guesses to test with drivers.
import type { LatLng } from '../geo'

export type VehicleType = 'boda' | 'tuktuk' | 'car' | 'van'

export interface Vehicle {
  label: string
  emoji: string
  seats: number
  blurb: string
  base: number // KES, flag fall
  perKm: number // KES per km of real road
  min: number // KES minimum fare
  pass: number // KES, driver's daily pass
}

export const VEHICLES: Record<VehicleType, Vehicle> = {
  boda: { label: 'Boda', emoji: '🏍️', seats: 1, blurb: 'Fastest through traffic', base: 50, perKm: 25, min: 70, pass: 100 },
  tuktuk: { label: 'Tuk-tuk', emoji: '🛺', seats: 3, blurb: 'Cheap for 2–3 people', base: 80, perKm: 35, min: 100, pass: 150 },
  car: { label: 'Car', emoji: '🚗', seats: 4, blurb: 'Comfort in any weather', base: 150, perKm: 55, min: 250, pass: 300 },
  van: { label: 'Van', emoji: '🚐', seats: 7, blurb: 'Groups, luggage, moving', base: 250, perKm: 80, min: 400, pass: 400 },
}
export const VEHICLE_ORDER: VehicleType[] = ['boda', 'tuktuk', 'car', 'van']

/** Fare for a trip of `km` real road kilometres, rounded to KSh 10. The driver keeps all of it. */
export const fareFor = (type: VehicleType, km: number) => {
  const v = VEHICLES[type]
  return Math.round(Math.max(v.min, v.base + v.perKm * km) / 10) * 10
}

export interface Place extends LatLng {
  name: string
  sub: string
  icon: string
}

/** Real Eldoret places (OpenStreetMap). */
export const PLACES: Place[] = [
  { name: 'Eldoret Main Stage', sub: 'Muliro Street, town', icon: '🚌', lat: 0.51813, lng: 35.27274 },
  { name: 'Rupa Mall', sub: 'Eldoret–Nakuru Road', icon: '🛍️', lat: 0.51436, lng: 35.29095 },
  { name: 'Zion Mall', sub: 'Uganda Road, town', icon: '🛍️', lat: 0.51781, lng: 35.27835 },
  { name: 'Moi Teaching & Referral Hospital', sub: 'Nandi Road', icon: '🏥', lat: 0.51146, lng: 35.28084 },
  { name: 'Mediheal Hospital', sub: 'Eldoret–Nakuru Road', icon: '🏥', lat: 0.50766, lng: 35.29534 },
  { name: 'Huruma County Hospital', sub: 'Huruma', icon: '🏥', lat: 0.52916, lng: 35.24763 },
  { name: 'Moi University Town Campus', sub: 'Town', icon: '🎓', lat: 0.52224, lng: 35.27734 },
  { name: 'University of Eldoret', sub: 'Chepkoilel', icon: '🎓', lat: 0.57753, lng: 35.30655 },
  { name: 'Eldoret National Polytechnic', sub: 'Elgon View', icon: '🎓', lat: 0.48002, lng: 35.27059 },
  { name: 'Kipchoge Keino Stadium', sub: 'Town', icon: '🏟️', lat: 0.5261, lng: 35.28007 },
  { name: 'Eldoret International Airport', sub: 'Kapseret', icon: '✈️', lat: 0.40436, lng: 35.23329 },
  { name: 'Eldoret Railway Station', sub: 'Station Road', icon: '🚉', lat: 0.52351, lng: 35.2735 },
  { name: 'Sacred Heart Cathedral', sub: 'Town', icon: '⛪', lat: 0.5177, lng: 35.27974 },
  { name: 'Boma Inn', sub: 'Elgon View', icon: '🏨', lat: 0.50481, lng: 35.28387 },
  { name: 'Eka Hotel', sub: 'Eldoret–Nakuru Road', icon: '🏨', lat: 0.51431, lng: 35.29092 },
]

export interface Driver extends LatLng {
  id: string
  name: string
  phone: string
  type: VehicleType
  model: string
  plate: string
  colour: string
  rating: number
  trips: number
  online: boolean
}

const d = (id: string, name: string, type: VehicleType, model: string, plate: string, colour: string, rating: number, trips: number, lat: number, lng: number, n: number, online = true): Driver => ({
  id,
  name,
  phone: `07230000${String(n).padStart(2, '0')}`,
  type,
  model,
  plate,
  colour,
  rating,
  trips,
  lat,
  lng,
  online,
})

// Positions are real points on Eldoret roads (snapped with OpenStreetMap routing data).
export const seedDrivers: Driver[] = [
  d('drv-kiptoo', 'Kiptoo', 'boda', 'Bajaj Boxer 150', 'KMFA 214K', 'Red', 4.9, 1820, 0.486815, 35.275908, 1),
  d('drv-wekesa', 'Wekesa', 'boda', 'TVS HLX 125', 'KMFB 553L', 'Black', 4.8, 960, 0.517954, 35.274168, 2),
  d('drv-chebii', 'Chebii', 'boda', 'Honda Ace 125', 'KMFC 078M', 'Blue', 4.7, 640, 0.522243, 35.300082, 3),
  d('drv-rotich', 'Rotich', 'boda', 'Bajaj Boxer 150', 'KMFD 361N', 'Red', 4.9, 2210, 0.505644, 35.268722, 4),
  d('drv-omondi', 'Omondi', 'boda', 'TVS Star 100', 'KMFE 902P', 'Black', 4.6, 410, 0.483, 35.258, 5),
  d('drv-mercy', 'Mercy', 'tuktuk', 'Bajaj RE', 'KTWA 145Q', 'Yellow', 4.9, 1305, 0.514294, 35.282801, 6),
  d('drv-barasa', 'Barasa', 'tuktuk', 'TVS King', 'KTWB 337R', 'Green', 4.7, 720, 0.516758, 35.261933, 7),
  d('drv-langat', 'Langat', 'tuktuk', 'Bajaj RE', 'KTWC 618S', 'Yellow', 4.8, 980, 0.479026, 35.304286, 8, false),
  d('drv-njeri', 'Njeri', 'car', 'Toyota Axio', 'KDK 482T', 'Silver', 4.9, 1540, 0.532957, 35.24613, 9),
  d('drv-korir', 'Korir', 'car', 'Toyota Probox', 'KDL 905U', 'White', 4.7, 860, 0.548149, 35.300192, 10),
  d('drv-mutua', 'Mutua', 'car', 'Mazda Demio', 'KDM 271V', 'Blue', 4.8, 1120, 0.522598, 35.277031, 11),
  d('drv-kosgei', 'Kosgei', 'van', 'Toyota Noah', 'KDN 640W', 'Grey', 4.8, 530, 0.512856, 35.296951, 12),
  d('drv-kibet', 'Kibet', 'boda', 'Bajaj Boxer 150', 'KMFF 117Q', 'Red', 4.8, 1390, 0.524127, 35.299662, 13),
  d('drv-wafula', 'Wafula', 'boda', 'TVS HLX 125', 'KMFG 486R', 'Black', 4.7, 780, 0.480092, 35.258062, 14),
  d('drv-jepchumba', 'Jepchumba', 'boda', 'Honda Ace 125', 'KMFH 205S', 'Blue', 4.9, 1120, 0.547665, 35.300567, 15),
  d('drv-ouma', 'Ouma', 'boda', 'Bajaj Boxer 150', 'KMFJ 739T', 'Red', 4.6, 350, 0.5341, 35.244947, 16),
  d('drv-ruto', 'Ruto', 'boda', 'TVS Star 100', 'KMFK 062U', 'Black', 4.8, 1675, 0.500672, 35.255742, 17),
  d('drv-nekesa', 'Nekesa', 'tuktuk', 'Bajaj RE', 'KTWD 851V', 'Yellow', 4.9, 640, 0.519596, 35.269889, 18),
  d('drv-tanui', 'Tanui', 'tuktuk', 'TVS King', 'KTWE 294W', 'Green', 4.7, 1010, 0.530216, 35.229664, 19),
  d('drv-cherono', 'Cherono', 'car', 'Toyota Vitz', 'KDP 318X', 'Red', 4.9, 870, 0.488052, 35.276025, 20),
  d('drv-mwangi', 'Mwangi', 'car', 'Nissan Note', 'KDQ 557Y', 'White', 4.8, 1450, 0.51042, 35.262812, 21),
  d('drv-sang', 'Sang', 'van', 'Nissan Caravan', 'KDR 903Z', 'White', 4.7, 410, 0.478677, 35.304763, 22),
  // Town centre: where most bodas wait for passengers.
  d('drv-kipruto', 'Kipruto', 'boda', 'Bajaj Boxer 150', 'KMFL 330A', 'Red', 4.8, 2040, 0.518497, 35.273799, 23),
  d('drv-otieno', 'Otieno', 'boda', 'TVS HLX 125', 'KMFM 471B', 'Black', 4.7, 1260, 0.516334, 35.280006, 24),
  d('drv-chepkoech', 'Chepkoech', 'boda', 'Honda Ace 125', 'KMFN 908C', 'Blue', 4.9, 870, 0.521095, 35.276168, 25),
  d('drv-simiyu', 'Simiyu', 'tuktuk', 'Bajaj RE', 'KTWF 126D', 'Yellow', 4.8, 1530, 0.514921, 35.27091, 26),
  d('drv-yego', 'Yego', 'car', 'Toyota Fielder', 'KDS 642E', 'Silver', 4.9, 1980, 0.520224, 35.279205, 27),
]

/** Demo speed: trips play 8× faster than real time so you can watch one end to end. */
export const DEMO_SPEED = 8

export const ksh = (n: number) => `KSh ${n.toLocaleString('en-KE')}`
export const clock = (t?: number) => (t ? new Date(t).toLocaleTimeString('en-KE', { hour: 'numeric', minute: '2-digit' }) : '')
/** Rough minutes for a vehicle to reach a point, before the real road route is known. */
export const roughEta = (km: number) => Math.max(2, Math.round(km * 1.35 * 2.6))
