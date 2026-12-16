// Ride maps for Nipeleke, on the same real OpenStreetMap base as Jirani. Loaded on demand.
import maplibregl from 'maplibre-gl'
import type * as GeoJSON from 'geojson'
import { useEffect, useRef, useState } from 'react'
import type { LatLng } from '../geo'
import { el, esc, ll, MapFrame, tip, useMap, useRecenter } from '../ui/maps'

type Coords = [number, number][]
export interface Nearby extends LatLng {
  id: string
  emoji: string
  /** Shown when the car is tapped, e.g. "Kipruto · Boda · 2 min away". */
  label?: string
}

const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches
const INK = () => (dark() ? '#f2f5f2' : '#111814')

function useNearby(map: maplibregl.Map | null, nearby: Nearby[] | undefined) {
  // Markers are kept per driver and moved, so cruising cars glide instead of blinking.
  const markers = useRef(new Map<string, maplibregl.Marker>())
  useEffect(() => {
    if (!map) return
    const seen = new Set<string>()
    for (const n of nearby ?? []) {
      seen.add(n.id)
      const m = markers.current.get(n.id)
      if (m) m.setLngLat(ll(n))
      else {
        const m = new maplibregl.Marker({ element: el('np-car', `<i>${n.emoji}</i>`, 'Driver nearby') }).setLngLat(ll(n)).addTo(map)
        if (n.label) m.setPopup(tip(esc(n.label)))
        markers.current.set(n.id, m)
      }
    }
    for (const [id, m] of markers.current) if (!seen.has(id)) (m.remove(), markers.current.delete(id))
  }, [map, nearby])
  useEffect(() => {
    const all = markers.current
    return () => {
      all.forEach((m) => m.remove())
      all.clear()
    }
  }, [map])
}

// ---------- pickup picker: drag the map under the pin ----------

export function PickMap({ value, onChange, nearby, className, offsetY = 0 }: { value: LatLng; onChange: (p: LatLng) => void; nearby?: Nearby[]; className?: string; offsetY?: number }) {
  const { ref, map, failed } = useMap({ center: value, zoom: 14.8 })
  const emitted = useRef('')
  const [moving, setMoving] = useState(false)
  useNearby(map, nearby)

  useEffect(() => {
    if (!map) return
    map.setPadding({ top: 0, bottom: offsetY, left: 0, right: 0 })
    const start = () => setMoving(true)
    const end = () => {
      setMoving(false)
      const c = map.getCenter()
      const p = { lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) }
      emitted.current = `${p.lat},${p.lng}`
      onChange(p)
    }
    map.on('movestart', start)
    map.on('moveend', end)
    return () => {
      map.off('movestart', start)
      map.off('moveend', end)
    }
  }, [map, onChange, offsetY])

  useEffect(() => {
    if (!map) return
    if (`${value.lat},${value.lng}` === emitted.current) return
    emitted.current = `${value.lat},${value.lng}`
    map.flyTo({ center: ll(value), zoom: Math.max(map.getZoom(), 14.8), duration: 800 })
  }, [map, value])

  return (
    <MapFrame refEl={ref} failed={failed} className={className}>
      <div className={`np-pickpin ${moving ? 'lifted' : ''}`} style={{ marginTop: -offsetY / 2 }} aria-hidden="true">
        <span />
      </div>
    </MapFrame>
  )
}

// ---------- trip map: pickup, drop-off, routes and the moving vehicle ----------

export interface TripMapProps {
  pickup: LatLng
  dropoff?: LatLng
  trip?: Coords // pickup → drop-off, real road
  approach?: Coords // driver → pickup, real road
  car?: { pos: [number, number]; emoji: string; label?: string } | null
  nearby?: Nearby[]
  /** Re-fit the view when this changes. */
  fitKey: string
  /** Fit only these coordinates (defaults to everything drawn). */
  focus?: Coords
  pad?: { top: number; bottom: number }
  /** No stops: just show the vehicle where it is (driver waiting for trips). */
  idle?: boolean
  className?: string
}

export function TripMap({ pickup, dropoff, trip, approach, car, nearby, fitKey, focus, pad = { top: 90, bottom: 320 }, idle, className }: TripMapProps) {
  const { ref, map, failed } = useMap({ center: pickup, zoom: 14.5 })
  const carRef = useRef<maplibregl.Marker | null>(null)
  const shown = useRef<[number, number] | null>(null)
  const { fit, button, setMoved, movedRef } = useRecenter(map, pad.bottom > 100 ? pad.bottom + 10 : 12)
  useNearby(map, nearby)

  // Lines
  useEffect(() => {
    if (!map) return
    const set = (id: string, coords: Coords | undefined, paint: maplibregl.LineLayerSpecification['paint'], casing: boolean) => {
      const data: GeoJSON.Feature<GeoJSON.LineString> = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords && coords.length > 1 ? coords : [] } }
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined
      if (src) return src.setData(data)
      map.addSource(id, { type: 'geojson', data })
      if (casing) map.addLayer({ id: id + '-casing', type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': dark() ? '#0e1210' : '#ffffff', 'line-width': 9 } })
      map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint })
    }
    set('np-trip', trip, { 'line-color': INK(), 'line-width': 5 }, true)
    set('np-approach', approach, { 'line-color': '#2463c7', 'line-width': 4, 'line-dasharray': [1.2, 1.4] }, false)
  }, [map, trip, approach])

  // Stops
  useEffect(() => {
    if (!map || idle) return
    const name = (p: LatLng) => ('label' in p && typeof p.label === 'string' ? esc(p.label) : '')
    const ms = [new maplibregl.Marker({ element: el('np-stop from', '', 'Pickup') }).setLngLat(ll(pickup)).setPopup(tip(`Pickup<small>${name(pickup)}</small>`)).addTo(map)]
    if (dropoff) ms.push(new maplibregl.Marker({ element: el('np-stop to', '', 'Drop-off') }).setLngLat(ll(dropoff)).setPopup(tip(`Drop-off<small>${name(dropoff)}</small>`)).addTo(map))
    return () => ms.forEach((m) => m.remove())
  }, [map, pickup, dropoff, idle])

  // Fit view
  useEffect(() => {
    if (!map) return
    const pts: Coords = focus?.length ? focus : [ll(pickup), ...(dropoff ? [ll(dropoff)] : []), ...(trip ?? []), ...(approach ?? [])]
    const frame = () => {
      if (pts.length < 2) return map.easeTo({ center: ll(pickup), zoom: 15.5, padding: { top: pad.top, bottom: pad.bottom, left: 0, right: 0 }, duration: 600 })
      const b = new maplibregl.LngLatBounds(pts[0], pts[0])
      pts.forEach((c) => b.extend(c))
      map.fitBounds(b, { padding: { top: pad.top + 30, bottom: pad.bottom + 20, left: 50, right: 50 }, maxZoom: 16.5, duration: 700 })
    }
    fit.current = frame
    // A waiting driver exploring the map keeps their view; trips re-frame on each new step.
    if (idle && movedRef.current) return
    frame()
    setMoved(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey, !!trip, !!approach, pad.top, pad.bottom])

  // Moving vehicle
  useEffect(() => {
    if (!map) return
    if (!car) {
      carRef.current?.remove()
      carRef.current = null
      shown.current = null
      return
    }
    if (!carRef.current) {
      carRef.current = new maplibregl.Marker({ element: el('map-pin rider', `<span><i>${car.emoji}</i></span>`, car.label ?? 'Your driver') }).setLngLat(car.pos).addTo(map)
      if (car.label) carRef.current.setPopup(tip(esc(car.label)))
      shown.current = car.pos
      return
    }
    const from = shown.current ?? car.pos
    const to = car.pos
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const f = Math.min(1, (t - t0) / 950)
      const p: [number, number] = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f]
      carRef.current?.setLngLat(p)
      shown.current = p
      if (f < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [map, car?.pos[0], car?.pos[1], car?.emoji]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      carRef.current?.remove()
    },
    [],
  )

  return (
    <MapFrame refEl={ref} failed={failed} className={className}>
      {button}
    </MapFrame>
  )
}
