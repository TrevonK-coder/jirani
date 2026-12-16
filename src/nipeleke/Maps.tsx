// Lazy wrappers: the map engine loads only when a map is on screen.
import { lazy, Suspense } from 'react'
import type { ComponentProps } from 'react'

const load = () => import('./rideMaps')
const LazyPick = lazy(() => load().then((m) => ({ default: m.PickMap })))
const LazyTrip = lazy(() => load().then((m) => ({ default: m.TripMap })))

const Skel = ({ className }: { className?: string }) => <div className={`map-frame map-skel ${className ?? ''}`} role="img" aria-label="Loading map" />

export const PickMap = (p: ComponentProps<typeof LazyPick>) => (
  <Suspense fallback={<Skel className={p.className} />}>
    <LazyPick {...p} />
  </Suspense>
)
export const TripMap = (p: ComponentProps<typeof LazyTrip>) => (
  <Suspense fallback={<Skel className={p.className} />}>
    <LazyTrip {...p} />
  </Suspense>
)
export type { Nearby } from './rideMaps'
