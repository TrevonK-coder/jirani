import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { fetchRoute, haversineKm, placeLabel, pointAlong } from '../geo'
import type { LatLng } from '../geo'
import { dayKey } from '../pricing'
import { chance, cruisePos } from './cruise'
import { DEMO_SPEED, seedDrivers, VEHICLES } from './data'
import type { Driver, VehicleType } from './data'

// Demo store for Nipeleke: lives in localStorage on this phone and syncs across tabs,
// so a passenger tab and a driver tab can play a trip together. Swap for the backend later.

export type RideStatus = 'searching' | 'accepted' | 'arrived' | 'on_trip' | 'completed' | 'cancelled'
export type Pay = 'cash' | 'mpesa'

export interface Stop extends LatLng {
  label: string
}

export interface Ride {
  id: string
  passenger: string
  passengerPhone: string
  type: VehicleType
  pickup: Stop
  dropoff: Stop
  km: number // real road distance of the trip
  mins: number // real ride time of the trip
  fare: number
  pay: Pay
  pin: string // 4-digit code the passenger tells the driver before the trip starts
  status: RideStatus
  offerTo?: string // driver currently being offered the ride
  declined: string[]
  driverId?: string
  driverStart?: LatLng // where the driver was when they accepted
  approachMins?: number
  rating?: number
  demoForDriver?: boolean // made-up passenger from the driver demo button
  times: Partial<Record<RideStatus, number>>
  createdAt: number
}

export interface DriverPass {
  id: string
  driverId: string
  date: string
  price: number
  paidAt: number
  ref: string
}

interface State {
  drivers: Driver[]
  rides: Ride[]
  passes: DriverPass[]
  profile: { name: string; phone: string }
}

export interface NewRide {
  type: VehicleType
  pickup: Stop
  dropoff: Stop
  km: number
  mins: number
  fare: number
  pay: Pay
}

interface Store extends State {
  request: (r: NewRide) => Ride | null
  cancel: (id: string) => void
  accept: (id: string, driverId: string) => void
  decline: (id: string, driverId: string) => void
  arrive: (id: string) => void
  start: (id: string) => void
  finish: (id: string) => void
  rate: (id: string, stars: number) => void
  saveProfile: (p: Partial<State['profile']>) => void
  toggleOnline: (driverId: string) => void
  hasPass: (driverId: string) => boolean
  buyPass: (driverId: string) => DriverPass
  demoRequestFor: (driverId: string) => void
  reset: () => void
}

const KEY = 'nipeleke-demo-v1'
const fresh = (): State => ({ drivers: seedDrivers, rides: [], passes: [], profile: { name: '', phone: '' } })
const ref = () => 'S' + Math.random().toString(36).slice(2, 10).toUpperCase()
const pin = () => String(1000 + Math.floor(Math.random() * 9000))

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = { ...fresh(), ...(JSON.parse(raw) as Partial<State>) }
      // Drivers added in later versions join older saved demos.
      s.drivers = [...s.drivers, ...seedDrivers.filter((x) => !s.drivers.some((y) => y.id === x.id))]
      // New day: drivers without today's pass go offline.
      const today = dayKey()
      const paid = new Set(s.passes.filter((p) => p.date === today).map((p) => p.driverId))
      return { ...s, drivers: s.drivers.map((dr) => (dr.online && !paid.has(dr.id) && s.passes.length ? { ...dr, online: false } : dr)) }
    }
  } catch {
    /* start over */
  }
  return fresh()
}

/** Rough approach time for a driver, before the real route comes back. */
const roughMins = (a: LatLng, b: LatLng) => Math.max(2, Math.round(haversineKm(a, b) * 1.35 * 2.6))

/** Drivers on a trip right now. */
export const busyDrivers = (rides: Ride[]) => new Set(rides.filter((r) => r.driverId && activeRide(r)).map((r) => r.driverId!))

/** Where every driver is right now (free online drivers cruise around; see cruise.ts). */
export const driverAt = (d: Driver, rides: Ride[], now = Date.now()) => cruisePos(d, now, busyDrivers(rides).has(d.id))

/** Nearest free online driver of this type who has not declined. */
export function nearestDriver(drivers: Driver[], type: VehicleType, at: LatLng, skip: string[] = [], rides: Ride[] = []) {
  const busy = busyDrivers(rides)
  const now = Date.now()
  return drivers
    .filter((x) => x.type === type && x.online && !skip.includes(x.id) && !busy.has(x.id))
    .map((x) => ({ x, d: haversineKm(cruisePos(x, now, false), at) }))
    .sort((a, b) => a.d - b.d)[0]?.x
}

const Ctx = createContext<Store | null>(null)

export function RideProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* memory only */
    }
  }, [state])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue) as State)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const patch = useCallback((id: string, fn: (r: Ride) => Partial<Ride> | null) => {
    setState((s) => ({
      ...s,
      rides: s.rides.map((r) => {
        if (r.id !== id) return r
        const p = fn(r)
        if (!p) return r
        const times = p.status ? { ...r.times, [p.status]: Date.now() } : r.times
        return { ...r, ...p, times }
      }),
    }))
  }, [])

  const accept = useCallback(
    (id: string, driverId: string) => {
      const dr = stateRef.current.drivers.find((x) => x.id === driverId)
      const ride = stateRef.current.rides.find((x) => x.id === id)
      if (!dr || !ride) return
      const p = cruisePos(dr, Date.now(), false)
      const start = { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }
      setState((s) => ({ ...s, drivers: s.drivers.map((x) => (x.id === driverId ? { ...x, ...start } : x)) }))
      patch(id, (r) => (r.status === 'searching' ? { status: 'accepted', driverId, driverStart: start, offerTo: undefined, approachMins: roughMins(start, r.pickup) } : null))
      // Replace the rough estimate with the real road time.
      fetchRoute(start, ride.pickup).then((rt) => patch(id, (r) => (r.status === 'accepted' && r.driverId === driverId ? { approachMins: rt.mins } : null)))
    },
    [patch],
  )

  const decline = useCallback(
    (id: string, driverId: string) =>
      patch(id, (r) => {
        if (r.status !== 'searching' || r.offerTo !== driverId) return null
        const declined = [...r.declined, driverId]
        const next = nearestDriver(stateRef.current.drivers, r.type, r.pickup, declined, stateRef.current.rides)
        return { declined, offerTo: next?.id, times: { ...r.times, searching: Date.now() } }
      }),
    [patch],
  )

  // ---- simulation: offers, arrival, trip end (runs in whichever tab is open) ----
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now()
      for (const r of stateRef.current.rides) {
        if (r.status === 'searching' && r.offerTo && now - (r.times.searching ?? r.createdAt) > 3500) {
          // Demo drivers answer after a moment: most accept, about 1 in 5 is busy and declines
          // (at most twice per request). A driver tab can answer sooner.
          if (r.declined.length < 2 && chance(r.id + r.offerTo, 20)) decline(r.id, r.offerTo)
          else accept(r.id, r.offerTo)
        } else if (r.status === 'searching' && !r.offerTo && now - r.createdAt > 20000) {
          patch(r.id, (x) => (x.status === 'searching' ? { status: 'cancelled' } : null))
        } else if (r.status === 'accepted' && r.times.accepted && now - r.times.accepted > ((r.approachMins ?? 5) * 60000) / DEMO_SPEED) {
          patch(r.id, (x) => (x.status === 'accepted' ? { status: 'arrived' } : null))
        } else if (r.status === 'on_trip' && r.times.on_trip && now - r.times.on_trip > (r.mins * 60000) / DEMO_SPEED) {
          finishRef.current(r.id)
        }
      }
    }, 1000)
    return () => clearInterval(t)
  }, [accept, decline, patch])

  const finish = useCallback((id: string) => {
    setState((s) => {
      const ride = s.rides.find((r) => r.id === id)
      if (!ride || ride.status !== 'on_trip') return s
      return {
        ...s,
        rides: s.rides.map((r) => (r.id === id ? { ...r, status: 'completed', times: { ...r.times, completed: Date.now() } } : r)),
        // The driver is now where the passenger got off.
        drivers: s.drivers.map((x) => (x.id === ride.driverId ? { ...x, lat: ride.dropoff.lat, lng: ride.dropoff.lng, trips: x.trips + 1 } : x)),
      }
    })
  }, [])
  const finishRef = useRef(finish)
  finishRef.current = finish

  const store = useMemo<Store>(
    () => ({
      ...state,
      request: (n) => {
        const s = stateRef.current
        const near = nearestDriver(s.drivers, n.type, n.pickup, [], s.rides)
        const now = Date.now()
        const ride: Ride = {
          ...n,
          id: `NP-${String(now).slice(-5)}`,
          passenger: s.profile.name || 'Passenger',
          passengerPhone: s.profile.phone,
          pin: pin(),
          status: 'searching',
          offerTo: near?.id,
          declined: [],
          times: { searching: now },
          createdAt: now,
        }
        setState((st) => ({ ...st, rides: [ride, ...st.rides] }))
        return ride
      },
      cancel: (id) => patch(id, (r) => (r.status === 'completed' || r.status === 'cancelled' ? null : { status: 'cancelled' })),
      accept,
      decline,
      arrive: (id) => patch(id, (r) => (r.status === 'accepted' ? { status: 'arrived' } : null)),
      start: (id) => patch(id, (r) => (r.status === 'arrived' || r.status === 'accepted' ? { status: 'on_trip' } : null)),
      finish,
      rate: (id, stars) => patch(id, () => ({ rating: stars })),
      saveProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
      toggleOnline: (driverId) => setState((s) => ({ ...s, drivers: s.drivers.map((x) => (x.id === driverId ? { ...x, online: !x.online } : x)) })),
      hasPass: (driverId) => stateRef.current.passes.some((p) => p.driverId === driverId && p.date === dayKey()),
      buyPass: (driverId) => {
        const dr = stateRef.current.drivers.find((x) => x.id === driverId)!
        const pass: DriverPass = { id: `dp-${Date.now().toString(36)}`, driverId, date: dayKey(), price: VEHICLES[dr.type].pass, paidAt: Date.now(), ref: ref() }
        setState((s) => ({ ...s, passes: [pass, ...s.passes], drivers: s.drivers.map((x) => (x.id === driverId ? { ...x, online: true } : x)) }))
        return pass
      },
      demoRequestFor: (driverId) => {
        // A made-up passenger a short ride away asks this driver for a trip to a real place.
        const dr = stateRef.current.drivers.find((x) => x.id === driverId)
        if (!dr) return
        const now = Date.now()
        const pickup: Stop = { lat: dr.lat + 0.004, lng: dr.lng + 0.003, label: 'Passenger pin near you' }
        const places = [
          { label: 'Rupa Mall', lat: 0.51436, lng: 35.29095 },
          { label: 'Eldoret Main Stage', lat: 0.51813, lng: 35.27274 },
          { label: 'Moi Teaching & Referral Hospital', lat: 0.51146, lng: 35.28084 },
          { label: 'Zion Mall', lat: 0.51781, lng: 35.27835 },
        ]
        const dropoff = places[Math.floor(Math.random() * places.length)]
        const km = Math.max(1, haversineKm(pickup, dropoff) * 1.35)
        const v = VEHICLES[dr.type]
        const ride: Ride = {
          id: `NP-${String(now).slice(-5)}`,
          passenger: ['Achieng', 'Jepkemoi', 'Brian', 'Wanjiru', 'Kipchumba'][Math.floor(Math.random() * 5)],
          passengerPhone: '0711000099',
          type: dr.type,
          pickup,
          dropoff,
          km: Math.round(km * 10) / 10,
          mins: Math.max(3, Math.round(km * 2.6)),
          fare: Math.round(Math.max(v.min, v.base + v.perKm * km) / 10) * 10,
          pay: Math.random() > 0.5 ? 'cash' : 'mpesa',
          pin: pin(),
          status: 'searching',
          offerTo: driverId,
          declined: [],
          demoForDriver: true,
          times: { searching: now + 600000 }, // waits for this driver to answer (no auto-accept)
          createdAt: now,
        }
        setState((s) => ({ ...s, rides: [ride, ...s.rides] }))
        placeLabel(pickup).then((l) => l && patch(ride.id, (r) => ({ pickup: { ...r.pickup, label: l } })))
        fetchRoute(pickup, dropoff).then((rt) =>
          patch(ride.id, () => ({ km: Math.round(rt.km * 10) / 10, mins: rt.mins, fare: Math.round(Math.max(v.min, v.base + v.perKm * rt.km) / 10) * 10 })),
        )
      },
      reset: () => setState(fresh()),
    }),
    [state, patch, accept, decline, finish],
  )

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useRides() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useRides must be used inside RideProvider')
  return s
}

// ---------- helpers ----------

export const activeRide = (r: Ride) => r.status !== 'completed' && r.status !== 'cancelled'

/** How far along its current leg the vehicle is (0..1), from the clock. */
export function legProgress(r: Ride, now: number) {
  if (r.status === 'accepted' && r.times.accepted) return Math.min(1, (now - r.times.accepted) / (((r.approachMins ?? 5) * 60000) / DEMO_SPEED))
  if (r.status === 'on_trip' && r.times.on_trip) return Math.min(1, (now - r.times.on_trip) / ((r.mins * 60000) / DEMO_SPEED))
  return r.status === 'arrived' ? 1 : 0
}

/** Minutes left on the current leg, in real-world minutes. */
export function minsLeft(r: Ride, now: number) {
  const leg = r.status === 'accepted' ? (r.approachMins ?? 5) : r.mins
  return Math.max(1, Math.round(leg * (1 - legProgress(r, now))))
}

export const vehicleAt = (coords: [number, number][] | undefined, t: number) => (coords && coords.length ? pointAlong(coords, t) : null)

export function useNow(ms = 1000, on = true) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms, on])
  return now
}
