// Demo realism: drivers who are online and free drive slowly around their area on real roads,
// like on a real ride app. Positions come from the clock and a fixed loop per driver, so every
// open tab shows the same car in the same place without saving anything.
import { fetchRoute, haversineKm } from '../geo'
import type { LatLng } from '../geo'
import { PLACES } from './data'
import type { Driver } from './data'

type Coords = [number, number][]
const loops = new Map<string, Coords | 'loading'>()

const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Deterministic yes/no per key, true about `pct`% of the time (same answer in every tab). */
export const chance = (key: string, pct: number) => hash(key) % 100 < pct

/** A short loop for a driver: from their spot toward a place 1–3 km away, kept to ~1.5 km of road. */
function loopFor(d: Driver, onReady: () => void): Coords | null {
  const hit = loops.get(d.id)
  if (hit === 'loading') return null
  if (hit) return hit
  loops.set(d.id, 'loading')
  const near = PLACES.filter((p) => {
    const km = haversineKm(p, d)
    return km > 0.8 && km < 3.5
  })
  const target = (near.length ? near : PLACES)[hash(d.id) % (near.length || PLACES.length)]
  fetchRoute(d, target).then((r) => {
    if (!r.real || r.coords.length < 2) return loops.set(d.id, [])
    // Keep the first ~1.5 km so cars stay around their own area.
    const out: Coords = [r.coords[0]]
    let km = 0
    for (let i = 1; i < r.coords.length && km < 1.5; i++) {
      km += haversineKm({ lat: r.coords[i - 1][1], lng: r.coords[i - 1][0] }, { lat: r.coords[i][1], lng: r.coords[i][0] })
      out.push(r.coords[i])
    }
    loops.set(d.id, out)
    onReady()
  })
  return null
}

function along(c: Coords, t: number): LatLng {
  // t in 0..1 along the polyline, by vertex count (good enough for short loops).
  const f = t * (c.length - 1)
  const i = Math.min(c.length - 2, Math.floor(f))
  const k = f - i
  return { lng: c[i][0] + (c[i + 1][0] - c[i][0]) * k, lat: c[i][1] + (c[i + 1][1] - c[i][1]) * k }
}

const PERIOD = 150000 // one way along the loop, ms

/** Where a free, online driver is right now. Busy or offline drivers stay where the store has them. */
export function cruisePos(d: Driver, now: number, busy: boolean, onReady: () => void = () => {}): LatLng {
  if (!d.online || busy) return { lat: d.lat, lng: d.lng }
  const c = loopFor(d, onReady)
  if (!c || c.length < 2) return { lat: d.lat, lng: d.lng }
  const x = ((now + (hash(d.id) % PERIOD)) / PERIOD) % 2
  return along(c, x < 1 ? x : 2 - x) // there and back
}
