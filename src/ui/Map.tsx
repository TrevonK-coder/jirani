// Light wrappers that load the map engine only when a map is on screen.
import { lazy, Suspense, useEffect, useState } from 'react'
import type { ComponentProps } from 'react'
import { fetchRoute, placeLabel } from '../geo'
import type { LatLng, Route } from '../geo'

const maps = () => import('./maps')
const LazyRoute = lazy(() => maps().then((m) => ({ default: m.RouteMap })))
const LazyShops = lazy(() => maps().then((m) => ({ default: m.ShopsMap })))
const LazyPicker = lazy(() => maps().then((m) => ({ default: m.PinPicker })))
const LazySpot = lazy(() => maps().then((m) => ({ default: m.SpotMap })))

type P<T> = T extends React.LazyExoticComponent<infer C> ? ComponentProps<C> : never

const Skeleton = ({ className }: { className?: string }) => (
  <div className={`map-frame map-skel ${className ?? ''}`} aria-label="Loading map" role="img" />
)

export const RouteMap = (p: P<typeof LazyRoute>) => (
  <Suspense fallback={<Skeleton className={p.className} />}>
    <LazyRoute {...p} />
  </Suspense>
)
export const ShopsMap = (p: P<typeof LazyShops>) => (
  <Suspense fallback={<Skeleton className={p.className} />}>
    <LazyShops {...p} />
  </Suspense>
)
export const PinPicker = (p: P<typeof LazyPicker>) => (
  <Suspense fallback={<Skeleton className={`picker ${p.className ?? ''}`} />}>
    <LazyPicker {...p} />
  </Suspense>
)
export const SpotMap = (p: P<typeof LazySpot>) => (
  <Suspense fallback={<Skeleton className={p.className} />}>
    <LazySpot {...p} />
  </Suspense>
)

/** Real road route between two points (cached). */
export function useRoute(from: LatLng, to: LatLng) {
  const [route, setRoute] = useState<Route | null>(null)
  const k = `${from.lat},${from.lng};${to.lat},${to.lng}`
  useEffect(() => {
    let live = true
    fetchRoute(from, to).then((r) => live && setRoute(r))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k])
  return route
}

/** Street name for a point, e.g. "Ramogi Drive, Elgon View". */
export function usePlace(p: LatLng | undefined) {
  const [label, setLabel] = useState('')
  const k = p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : ''
  useEffect(() => {
    if (!p) return
    let live = true
    const t = setTimeout(() => placeLabel(p).then((l) => live && setLabel(l)), 350)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k])
  return p ? label : ''
}

/** Ask the phone for its GPS position. */
export function locateMe(): Promise<LatLng> {
  return new Promise((ok, fail) => {
    if (!navigator.geolocation) return fail(new Error('unsupported'))
    navigator.geolocation.getCurrentPosition(
      (pos) => ok({ lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) }),
      fail,
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    )
  })
}
