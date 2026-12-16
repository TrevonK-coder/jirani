// Real geography for Jirani: Eldoret estates, road routes and addresses.
//
// Data: © OpenStreetMap contributors (ODbL). Estate centres are the OSM place=suburb
// points for each estate. Road routes come from OSRM (OpenStreetMap routing) and
// street names from Nominatim (OpenStreetMap search). Both are free public services
// meant for light use; before launch we move to a hosted plan or our own server
// (see docs/MAPS.md). Every function here falls back to straight-line maths so the
// app keeps working offline or if a service is down.

export interface LatLng {
  lat: number
  lng: number
}

export interface Estate extends LatLng {
  name: string
}

/** Eldoret estates, centre points from OpenStreetMap (place=suburb nodes). */
export const ESTATES: Estate[] = [
  { name: 'Elgon View', lat: 0.4859, lng: 35.27361 },
  { name: 'Kapsoya', lat: 0.52302, lng: 35.30165 },
  { name: 'Pioneer', lat: 0.50672, lng: 35.26985 },
  { name: 'Annex', lat: 0.47964, lng: 35.30651 },
  { name: 'Langas', lat: 0.48137, lng: 35.25652 },
  { name: 'West Indies', lat: 0.51738, lng: 35.26121 },
  { name: 'Kimumu', lat: 0.54994, lng: 35.30232 },
  { name: 'Huruma', lat: 0.53531, lng: 35.24399 },
  { name: 'Munyaka', lat: 0.5286, lng: 35.30716 },
  { name: 'Kipkaren', lat: 0.50762, lng: 35.25808 },
  { name: 'Action', lat: 0.53338, lng: 35.28775 },
  { name: 'Kidiwa', lat: 0.53116, lng: 35.26132 },
  { name: 'Mushroom', lat: 0.48776, lng: 35.30729 },
  { name: 'Hazina', lat: 0.51418, lng: 35.29783 },
  { name: 'Jerusalem', lat: 0.53657, lng: 35.29282 },
  { name: 'Kamkunji', lat: 0.53665, lng: 35.2627 },
  { name: 'Oasis', lat: 0.47395, lng: 35.29524 },
]

export const ESTATE_NAMES = ESTATES.map((e) => e.name)

/** Eldoret town centre (OSM place=city). */
export const ELDORET: LatLng = { lat: 0.51983, lng: 35.27155 }

export const estatePoint = (name: string): LatLng => ESTATES.find((e) => e.name === name) ?? ESTATES[0]

export function nearestEstate(p: LatLng): Estate {
  let best = ESTATES[0]
  let bestD = Infinity
  for (const e of ESTATES) {
    const d = haversineKm(p, e)
    if (d < bestD) [best, bestD] = [e, d]
  }
  return best
}

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** True if the point is roughly in or around Eldoret (used to sanity-check GPS). */
export const nearEldoret = (p: LatLng) => haversineKm(p, ELDORET) < 25

// ---------- road routes (OSRM) ----------

export interface Route {
  coords: [number, number][] // [lng, lat], the real road path
  km: number
  mins: number // boda ride time
  real: boolean // false = straight-line estimate (routing unavailable)
}

const OSRM = 'https://router.project-osrm.org'
// Estate roads are slow (murram, bumps, matatu stops): pad the car estimate a little.
const BODA_FACTOR = 1.15
const key = (p: LatLng) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
const routeCache = new Map<string, Promise<Route>>()

function straightRoute(from: LatLng, to: LatLng): Route {
  const km = haversineKm(from, to) * 1.35 // roads are never straight
  return { coords: [[from.lng, from.lat], [to.lng, to.lat]], km, mins: Math.max(2, Math.round(km * 3)), real: false }
}

export function fetchRoute(from: LatLng, to: LatLng): Promise<Route> {
  const k = `${key(from)};${key(to)}`
  const hit = routeCache.get(k)
  if (hit) return hit
  const stored = readCache<Route>('route:' + k)
  if (stored) {
    const p = Promise.resolve(stored)
    routeCache.set(k, p)
    return p
  }
  const p = fetch(`${OSRM}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((j) => {
      const r = j.routes?.[0]
      if (!r) throw new Error('no route')
      const route: Route = {
        coords: r.geometry.coordinates,
        km: r.distance / 1000,
        mins: Math.max(2, Math.round((r.duration / 60) * BODA_FACTOR)),
        real: true,
      }
      writeCache('route:' + k, route)
      return route
    })
    .catch(() => {
      routeCache.delete(k) // try again next time
      return straightRoute(from, to)
    })
  routeCache.set(k, p)
  return p
}

/** Road distance and ride time from one point to many shops in a single request. */
export async function fetchDistances(from: LatLng, to: LatLng[]): Promise<{ km: number; mins: number }[]> {
  const fallback = to.map((t) => {
    const s = straightRoute(from, t)
    return { km: s.km, mins: s.mins }
  })
  if (!to.length) return []
  const k = 'table:' + key(from) + '>' + to.map(key).join('|')
  const stored = readCache<{ km: number; mins: number }[]>(k)
  if (stored) return stored
  try {
    const pts = [from, ...to].map((p) => `${p.lng},${p.lat}`).join(';')
    const r = await fetch(`${OSRM}/table/v1/driving/${pts}?sources=0&annotations=distance,duration`)
    if (!r.ok) return fallback
    const j = await r.json()
    const out = to.map((_, i) => {
      const m = j.distances?.[0]?.[i + 1]
      const s = j.durations?.[0]?.[i + 1]
      return m == null || s == null ? fallback[i] : { km: m / 1000, mins: Math.max(2, Math.round((s / 60) * BODA_FACTOR)) }
    })
    writeCache(k, out)
    return out
  } catch {
    return fallback
  }
}

/** Point a fraction t (0..1) of the way along a route, by distance. */
export function pointAlong(coords: [number, number][], t: number): [number, number] {
  if (coords.length < 2 || t <= 0) return coords[0]
  if (t >= 1) return coords[coords.length - 1]
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < coords.length; i++) {
    const d = haversineKm({ lng: coords[i - 1][0], lat: coords[i - 1][1] }, { lng: coords[i][0], lat: coords[i][1] })
    seg.push(d)
    total += d
  }
  let left = t * total
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i]) {
      const f = seg[i] ? left / seg[i] : 0
      const [a, b] = [coords[i], coords[i + 1]]
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
    }
    left -= seg[i]
  }
  return coords[coords.length - 1]
}

// ---------- street names (Nominatim) ----------

const placeCache = new Map<string, Promise<string>>()

/** Short human label for a point, e.g. "Ramogi Drive, Elgon View". */
export function placeLabel(p: LatLng): Promise<string> {
  const k = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
  const hit = placeCache.get(k)
  if (hit) return hit
  const stored = readCache<string>('place:' + k)
  if (stored) return Promise.resolve(stored)
  const prom = fetch(`https://nominatim.openstreetmap.org/reverse?lat=${p.lat}&lon=${p.lng}&format=jsonv2&zoom=17&addressdetails=1`, {
    headers: { 'Accept-Language': 'en' },
  })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((j) => {
      const a = j.address ?? {}
      const near = a.road || a.amenity || a.building || a.shop || j.name
      const area = a.neighbourhood || a.suburb || a.quarter || a.village || nearestEstate(p).name
      const label = [near, area].filter(Boolean).join(', ') || nearestEstate(p).name
      writeCache('place:' + k, label)
      return label
    })
    .catch(() => {
      placeCache.delete(k)
      return `Near ${nearestEstate(p).name}`
    })
  placeCache.set(k, prom)
  return prom
}

/** The street part of a saved place label, without repeating the estate name. */
export function streetOnly(place: string | undefined, estate: string) {
  if (!place) return ''
  const suffix = `, ${estate}`
  const trimmed = (place.endsWith(suffix) ? place.slice(0, -suffix.length) : place).trim()
  return trimmed === estate || /^Near /.test(trimmed) ? '' : trimmed
}

/** Search real places around Eldoret by name (OpenStreetMap). */
export async function searchPlaces(q: string): Promise<{ name: string; sub: string; lat: number; lng: number }[]> {
  const query = q.trim()
  if (query.length < 3) return []
  const k = 'search:' + query.toLowerCase()
  const stored = readCache<{ name: string; sub: string; lat: number; lng: number }[]>(k)
  if (stored) return stored
  try {
    const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&limit=8&countrycodes=ke&viewbox=35.15,0.62,35.42,0.38&bounded=1&addressdetails=1`
    const r = await fetch(u, { headers: { 'Accept-Language': 'en' } })
    if (!r.ok) return []
    const j = (await r.json()) as { name?: string; display_name: string; lat: string; lon: string; address?: Record<string, string> }[]
    const out = j.map((x) => {
      const a = x.address ?? {}
      const name = x.name || x.display_name.split(',')[0]
      const sub = [a.road, a.neighbourhood || a.suburb || a.quarter, a.city || a.town || 'Eldoret'].filter((v) => v && v !== name).slice(0, 2).join(', ')
      return { name, sub, lat: +(+x.lat).toFixed(6), lng: +(+x.lon).toFixed(6) }
    })
    writeCache(k, out)
    return out
  } catch {
    return []
  }
}

// ---------- links ----------

/** Turn-by-turn in Apple Maps (iPhone). Opens the Maps app on iPhone, the web map elsewhere. */
export const appleDirections = (to: LatLng, from?: LatLng) =>
  `https://maps.apple.com/?${from ? `saddr=${from.lat},${from.lng}&` : ''}daddr=${to.lat},${to.lng}&dirflg=d`

/** A pinned place in Google Maps / Apple Maps. */
export const googlePlace = (p: LatLng) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
export const applePlace = (p: LatLng, name: string) => `https://maps.apple.com/?ll=${p.lat},${p.lng}&q=${encodeURIComponent(name)}`

/** Turn-by-turn in Google Maps, for riders. */
export const googleDirections = (to: LatLng, from?: LatLng) =>
  `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${to.lat},${to.lng}&travelmode=driving`

// ---------- small persistent cache ----------

const CACHE = 'jirani-geo-v1'
let mem: Record<string, unknown> | null = null
function bag(): Record<string, unknown> {
  if (mem) return mem
  try {
    mem = JSON.parse(localStorage.getItem(CACHE) || '{}')
  } catch {
    mem = {}
  }
  return mem!
}
function readCache<T>(k: string): T | undefined {
  return bag()[k] as T | undefined
}
function writeCache(k: string, v: unknown) {
  const b = bag()
  b[k] = v
  const keys = Object.keys(b)
  if (keys.length > 80) for (const old of keys.slice(0, keys.length - 80)) delete b[old]
  try {
    localStorage.setItem(CACHE, JSON.stringify(b))
  } catch {
    /* storage full: memory only */
  }
}
