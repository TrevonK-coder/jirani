// Real maps, drawn with MapLibre GL on OpenStreetMap data (tiles by OpenFreeMap: free,
// no API key). This file is loaded on demand so the rest of the app stays light;
// screens import the wrappers in ./Map.tsx instead.
import maplibregl from 'maplibre-gl'
import type * as GeoJSON from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import './maps.css'
import { useEffect, useRef, useState } from 'react'
import type { LatLng, Route } from '../geo'
import { fetchRoute, pointAlong } from '../geo'
import type { Shop } from '../types'
import { CATEGORIES } from './visuals'

const dark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches
const styleUrl = () => `https://tiles.openfreemap.org/styles/${dark() ? 'dark' : 'liberty'}`
export const BRAND = '#0b7a47'
export const ll = (p: LatLng): [number, number] => [p.lng, p.lat]

export function useMap(opts: { center: LatLng; zoom: number; interactive?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    let m: maplibregl.Map
    try {
      m = new maplibregl.Map({
        container: ref.current,
        style: styleUrl(),
        center: ll(opts.center),
        zoom: opts.zoom,
        interactive: opts.interactive ?? true,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxZoom: 18.5,
        minZoom: 10,
        cooperativeGestures: false,
      })
    } catch {
      setFailed(true) // no WebGL on this phone
      return
    }
    m.touchZoomRotate?.disableRotation()
    m.on('load', () => {
      setMap(m)
      // OpenStreetMap credit shows on load, then folds behind its (i) button.
      setTimeout(() => m.getContainer()?.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'), 4000)
    })
    m.on('error', (e) => {
      if (!m.loaded() && /style/i.test(String(e.error?.message))) setFailed(true)
    })
    return () => m.remove()
    // Created once per mount; later changes go through the map instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return { ref, map, failed }
}

export function el(className: string, html: string, label?: string) {
  const d = document.createElement('div')
  d.className = className
  d.innerHTML = html
  if (label) {
    d.setAttribute('role', 'img')
    d.setAttribute('aria-label', label)
  }
  return d
}

const shopPin = (shop: Pick<Shop, 'category' | 'name'>, extra = '') =>
  el(`map-pin shop ${extra}`, `<span style="background:${CATEGORIES[shop.category].tint}"><i>${CATEGORIES[shop.category].emoji}</i></span>`, shop.name)
const homePin = () => el('map-pin home', '<span><i>🏠</i></span>', 'Your drop-off point')
const riderPin = () => el('map-pin rider', '<span><i>🏍️</i></span>', 'Rider')
const youDot = () => el('map-you', '', 'You')

/** A small label that opens when a marker is tapped. */
export function tip(html: string) {
  return new maplibregl.Popup({ className: 'map-tip', closeButton: false, offset: 22, maxWidth: '240px' }).setHTML(html)
}
export const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * When the user pans or zooms the map themselves, offer a "Re-centre" button that puts the
 * view back. `fit` is the latest way to frame the map; set fit.current wherever the view is framed.
 */
export function useRecenter(map: maplibregl.Map | null, bottom = 12) {
  const [moved, setMovedState] = useState(false)
  const movedRef = useRef(false)
  const setMoved = (v: boolean) => {
    movedRef.current = v
    setMovedState(v)
  }
  const fit = useRef<(() => void) | null>(null)
  useEffect(() => {
    if (!map) return
    const user = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      movedRef.current = true
      setMovedState(true)
    }
    map.on('dragstart', user)
    map.on('zoomstart', user)
    return () => {
      map.off('dragstart', user)
      map.off('zoomstart', user)
    }
  }, [map])
  const button = moved ? (
    <button
      className="map-recenter"
      style={{ bottom }}
      onClick={() => {
        fit.current?.()
        setMoved(false)
      }}
    >
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      </svg>
      Re-centre
    </button>
  ) : null
  return { fit, button, setMoved, movedRef }
}

export function MapFrame({ refEl, failed, className, children }: { refEl: React.RefObject<HTMLDivElement | null>; failed: boolean; className?: string; children?: React.ReactNode }) {
  return (
    <div className={`map-frame ${className ?? ''}`}>
      <div ref={refEl} className="map-canvas" />
      {failed && <div className="map-failed">Map couldn't load on this phone. Everything else still works.</div>}
      {children}
    </div>
  )
}

// ---------- route map: tracking + rider job ----------

export interface RouteMapProps {
  from: LatLng
  to: LatLng
  shop: Pick<Shop, 'category' | 'name'>
  /** null = no rider on the map; 0..1 = how far along the road the rider is. */
  riderProgress: number | null
  className?: string
  /** Extra space for UI drawn over the map: [top, bottom] in px. */
  pad?: [number, number]
  onRoute?: (r: Route) => void
}

export function RouteMap({ from, to, shop, riderProgress, className, pad = [70, 40], onRoute }: RouteMapProps) {
  const { ref, map, failed } = useMap({ center: from, zoom: 14 })
  const [route, setRoute] = useState<Route | null>(null)
  const riderRef = useRef<maplibregl.Marker | null>(null)
  const shown = useRef<[number, number] | null>(null)
  const fromKey = `${from.lat},${from.lng}`
  const toKey = `${to.lat},${to.lng}`
  const { fit, button } = useRecenter(map)

  useEffect(() => {
    let live = true
    fetchRoute(from, to).then((r) => {
      if (!live) return
      setRoute(r)
      onRoute?.(r)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromKey, toKey])

  // Draw the road route, the shop and the drop-off.
  useEffect(() => {
    if (!map || !route) return
    const data: GeoJSON.Feature<GeoJSON.LineString> = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.coords } }
    const src = map.getSource('route') as maplibregl.GeoJSONSource | undefined
    if (src) src.setData(data)
    else {
      map.addSource('route', { type: 'geojson', data })
      map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9 } })
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': BRAND, 'line-width': 5, ...(route.real ? {} : { 'line-dasharray': [1.5, 1.5] }) },
      })
    }
    const a = new maplibregl.Marker({ element: shopPin(shop), anchor: 'bottom' }).setLngLat(ll(from)).setPopup(tip(`${esc(shop.name)}<small>Pickup</small>`)).addTo(map)
    const b = new maplibregl.Marker({ element: homePin(), anchor: 'bottom' }).setLngLat(ll(to)).setPopup(tip(`Drop-off<small>${route.km.toFixed(1)} km by road · about ${route.mins} min</small>`)).addTo(map)
    const bounds = new maplibregl.LngLatBounds()
    route.coords.forEach((c) => bounds.extend(c))
    const frame = (duration: number) => map.fitBounds(bounds, { padding: { top: pad[0] + 44, bottom: pad[1], left: 40, right: 40 }, maxZoom: 16.5, duration })
    frame(0)
    fit.current = () => frame(600)
    return () => {
      a.remove()
      b.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, route])

  // Rider marker glides along the real road to its new spot.
  useEffect(() => {
    if (!map || !route) return
    if (riderProgress == null) {
      riderRef.current?.remove()
      riderRef.current = null
      shown.current = null
      return
    }
    const target = pointAlong(route.coords, riderProgress)
    if (!riderRef.current) {
      riderRef.current = new maplibregl.Marker({ element: riderPin(), anchor: 'center' }).setLngLat(target).setPopup(tip('Rider<small>On the way</small>')).addTo(map)
      shown.current = target
      return
    }
    const start = shown.current ?? target
    const t0 = performance.now()
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const step = (t: number) => {
      const f = reduce ? 1 : Math.min(1, (t - t0) / 900)
      const e = 1 - (1 - f) ** 3
      const p: [number, number] = [start[0] + (target[0] - start[0]) * e, start[1] + (target[1] - start[1]) * e]
      riderRef.current?.setLngLat(p)
      shown.current = p
      if (f < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [map, route, riderProgress])

  useEffect(
    () => () => {
      riderRef.current?.remove()
    },
    [],
  )

  return (
    <MapFrame refEl={ref} failed={failed} className={className}>
      {button}
    </MapFrame>
  )
}

// ---------- shops near you ----------

export function ShopsMap({ here, shops, selected, onSelect, className }: { here: LatLng; shops: Shop[]; selected: string | null; onSelect: (id: string | null) => void; className?: string }) {
  const { ref, map, failed } = useMap({ center: here, zoom: 13.5 })
  const markers = useRef<Record<string, HTMLElement>>({})

  useEffect(() => {
    if (!map) return
    const made: maplibregl.Marker[] = []
    markers.current = {}
    for (const s of shops) {
      const node = shopPin(s, s.isOpen ? '' : 'closed')
      node.addEventListener('click', (e) => {
        e.stopPropagation()
        onSelect(s.id)
      })
      markers.current[s.id] = node
      made.push(new maplibregl.Marker({ element: node, anchor: 'bottom' }).setLngLat([s.lng, s.lat]).addTo(map))
    }
    made.push(new maplibregl.Marker({ element: youDot() }).setLngLat(ll(here)).addTo(map))
    const bounds = new maplibregl.LngLatBounds(ll(here), ll(here))
    shops.forEach((s) => bounds.extend([s.lng, s.lat]))
    map.fitBounds(bounds, { padding: { top: 60, bottom: 150, left: 40, right: 40 }, maxZoom: 15.5, duration: 0 })
    const clear = () => onSelect(null)
    map.on('click', clear)
    return () => {
      made.forEach((m) => m.remove())
      map.off('click', clear)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, here.lat, here.lng, shops.map((s) => s.id + s.isOpen).join()])

  useEffect(() => {
    for (const [id, node] of Object.entries(markers.current)) node.classList.toggle('on', id === selected)
    const s = shops.find((x) => x.id === selected)
    if (map && s) map.easeTo({ center: [s.lng, s.lat], duration: 500, offset: [0, -40] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, map])

  return <MapFrame refEl={ref} failed={failed} className={className} />
}

// ---------- drop-off pin picker ----------

export function PinPicker({ value, onChange, className }: { value: LatLng; onChange: (p: LatLng) => void; className?: string }) {
  const { ref, map, failed } = useMap({ center: value, zoom: 16.2 })
  const emitted = useRef<string>('')
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    if (!map) return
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
  }, [map, onChange])

  // Moved from outside (estate chosen, GPS found): fly there.
  useEffect(() => {
    if (!map) return
    if (`${value.lat},${value.lng}` === emitted.current) return
    emitted.current = `${value.lat},${value.lng}`
    map.flyTo({ center: ll(value), zoom: Math.max(map.getZoom(), 16), duration: 800 })
  }, [map, value])

  return (
    <MapFrame refEl={ref} failed={failed} className={`picker ${className ?? ''}`}>
      <div className={`picker-pin ${moving ? 'lifted' : ''}`} aria-hidden="true">
        <span>
          <i>🏠</i>
        </span>
      </div>
      <div className="picker-shadow" aria-hidden="true" />
    </MapFrame>
  )
}

// ---------- small static map ----------

export function SpotMap({ point, shop, className }: { point: LatLng; shop: Pick<Shop, 'category' | 'name'>; className?: string }) {
  const { ref, map, failed } = useMap({ center: point, zoom: 15.5, interactive: false })
  useEffect(() => {
    if (!map) return
    const m = new maplibregl.Marker({ element: shopPin(shop), anchor: 'bottom' }).setLngLat(ll(point)).addTo(map)
    return () => {
      m.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])
  return <MapFrame refEl={ref} failed={failed} className={className} />
}
