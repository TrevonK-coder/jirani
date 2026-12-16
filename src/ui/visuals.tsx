import type { OrderStatus, ShopCategory } from '../types'

export const CATEGORIES: Record<ShopCategory, { label: string; emoji: string; tint: string; deep: string }> = {
  mboga: { label: 'Mama mboga', emoji: '🥬', tint: '#dff3e4', deep: '#1f7a45' },
  butchery: { label: 'Butchery', emoji: '🥩', tint: '#fbe3e1', deep: '#b23a33' },
  general: { label: 'Duka', emoji: '🛒', tint: '#fff0d6', deep: '#b8700f' },
  gas: { label: 'Gas & water', emoji: '🔥', tint: '#e2edfb', deep: '#2a5fb0' },
  hardware: { label: 'Hardware', emoji: '🔨', tint: '#ece8f7', deep: '#5b4a9e' },
}

/** Shop cover made from the shop's own products: no photos needed for the demo. */
export function ShopCover({ category, emojis, size = 'md', closed }: { category: ShopCategory; emojis: string[]; size?: 'md' | 'lg'; closed?: boolean }) {
  const c = CATEGORIES[category]
  const picks = (emojis.length ? emojis : [c.emoji]).slice(0, 4)
  while (picks.length < 4) picks.push(picks[picks.length % Math.max(1, picks.length)] ?? c.emoji)
  return (
    <div className={`cover cover-${size} ${closed ? 'cover-closed' : ''}`} style={{ background: c.tint }} aria-hidden="true">
      <span className="cover-blob" style={{ background: c.deep }} />
      {picks.map((e, i) => (
        <span key={i} className={`cover-e cover-e${i}`}>
          {e}
        </span>
      ))}
    </div>
  )
}

/**
 * Stylised estate map for order tracking. Positions are illustrative (no live GPS yet):
 * the rider marker moves along the road according to the order status.
 */
export function TrackingMap({ status, shopEmoji }: { status: OrderStatus; shopEmoji: string }) {
  // Progress of the rider along the route (0 = at shop, 1 = at your gate)
  const progress: Record<OrderStatus, number> = { placed: 0, accepted: 0, assigned: 0, picked_up: 0.55, delivered: 1, cancelled: 0 }
  const p = progress[status]
  const showRider = status === 'assigned' || status === 'picked_up' || status === 'delivered'

  // Route: shop (60,210) → (60,120) → (200,120) → (200,60) → home (300,60)
  const route: [number, number][] = [
    [60, 210],
    [60, 120],
    [200, 120],
    [200, 60],
    [300, 60],
  ]
  const segLens = route.slice(1).map(([x, y], i) => Math.hypot(x - route[i][0], y - route[i][1]))
  const total = segLens.reduce((a, b) => a + b, 0)
  let d = p * total
  let rx = route[0][0],
    ry = route[0][1]
  for (let i = 0; i < segLens.length; i++) {
    if (d <= segLens[i]) {
      const t = segLens[i] ? d / segLens[i] : 0
      rx = route[i][0] + (route[i + 1][0] - route[i][0]) * t
      ry = route[i][1] + (route[i + 1][1] - route[i][1]) * t
      break
    }
    d -= segLens[i]
    ;[rx, ry] = route[i + 1]
  }
  const path = route.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')

  return (
    <div className="map" role="img" aria-label="Map showing the shop, your home and the rider">
      <svg viewBox="0 0 360 260" preserveAspectRatio="xMidYMid slice">
        <rect width="360" height="260" className="map-ground" />
        {/* plots / houses */}
        {[
          [90, 20, 80, 70],
          [230, 90, 110, 70],
          [90, 140, 90, 100],
          [220, 180, 120, 70],
          [0, 0, 40, 90],
          [250, 0, 110, 40],
        ].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} rx="10" className="map-plot" />
        ))}
        <circle cx="140" cy="200" r="22" className="map-tree" />
        <circle cx="300" cy="215" r="16" className="map-tree" />
        <circle cx="120" cy="50" r="14" className="map-tree" />
        {/* roads */}
        <path d="M60 260 V120 H360 M200 120 V0 M0 60 H360" className="map-road" />
        <path d="M60 260 V120 H360 M200 120 V0 M0 60 H360" className="map-road-line" />
        {/* route */}
        <path d={path} className="map-route-bg" />
        <path d={path} className="map-route" pathLength={1} style={{ strokeDasharray: `${p} 1` }} />
        {/* shop */}
        <g transform="translate(60 210)">
          <circle r="20" className="map-pin-shop" />
          <text y="7" textAnchor="middle" fontSize="20">
            {shopEmoji}
          </text>
        </g>
        {/* home */}
        <g transform="translate(300 60)">
          <circle r="20" className="map-pin-home" />
          <path d="M-8 2 0-7 8 2M-6 0v8h12V0" className="map-home-icon" />
        </g>
        {/* rider */}
        {showRider && (
          <g className="map-rider" style={{ transform: `translate(${rx}px, ${ry}px)` }}>
            <circle r="17" className="map-rider-ring" />
            <circle r="13" className="map-rider-dot" />
            <text y="5" textAnchor="middle" fontSize="14">
              🏍️
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}
