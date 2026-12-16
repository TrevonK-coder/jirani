import { useState } from 'react'
import { ksh, orderTotal, statusLabel, useStore } from '../store'
import { CallButton, TopBar, timeAgo } from './common'

const RIDER_KEY = 'jirani-me-rider'

export default function RiderApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  // Demo: pick which rider you are. Later: phone login, and the shop invites the rider.
  const [riderId, setRiderId] = useState<string | null>(() => localStorage.getItem(RIDER_KEY))
  const rider = store.riders.find((r) => r.id === riderId)

  if (!rider) {
    return (
      <div className="screen">
        <TopBar title="Which rider are you?" onBack={onExit} />
        <p className="hint">Demo mode: each rider belongs to one shop.</p>
        <div className="list">
          {store.riders.map((r) => {
            const shop = store.shops.find((s) => s.id === r.shopId)
            return (
              <button
                key={r.id}
                className="card card-btn"
                onClick={() => {
                  localStorage.setItem(RIDER_KEY, r.id)
                  setRiderId(r.id)
                }}
              >
                <strong>🏍️ {r.name}</strong>
                <small>
                  Rides for {shop?.name} · {r.plate}
                </small>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const shop = store.shops.find((s) => s.id === rider.shopId)!
  const mine = store.orders.filter((o) => o.riderId === rider.id)
  const active = mine.filter((o) => o.status === 'assigned' || o.status === 'picked_up')
  const doneToday = mine.filter((o) => o.status === 'delivered' && new Date(o.updatedAt).toDateString() === new Date().toDateString())

  return (
    <div className="screen">
      <TopBar
        title={`Hi ${rider.name}`}
        onBack={() => {
          localStorage.removeItem(RIDER_KEY)
          setRiderId(null)
          onExit()
        }}
      />
      <div className="stats">
        <div>
          <b>{active.length}</b>
          <small>To deliver</small>
        </div>
        <div>
          <b>{doneToday.length}</b>
          <small>Delivered today</small>
        </div>
      </div>
      <p className="hint">Riding for {shop.name}</p>

      <div className="list">
        {active.length === 0 && <p className="empty">No deliveries right now.</p>}
        {active.map((o) => (
          <div key={o.id} className="card order-card">
            <div className="row">
              <strong>
                {o.id} · {o.customerName}
              </strong>
              <span className={`pill pill-${o.status}`}>{statusLabel[o.status]}</span>
            </div>
            <small>{timeAgo(o.createdAt)}</small>
            <p className="landmark">📍 {o.landmark}</p>
            <p>
              {o.lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}
            </p>
            <div className="row">
              <span>{o.payment === 'cash' ? 'Collect cash' : 'Check M-Pesa SMS'}</span>
              <b>{ksh(orderTotal(o))}</b>
            </div>
            <div className="actions">
              <CallButton phone={o.customerPhone} label="Call" />
              {o.pin && (
                <a className="btn btn-ghost" href={`https://www.google.com/maps/dir/?api=1&destination=${o.pin.lat},${o.pin.lng}`} target="_blank" rel="noreferrer">
                  🗺️ Map
                </a>
              )}
              {o.status === 'assigned' ? (
                <button className="btn btn-primary" onClick={() => store.setStatus(o.id, 'picked_up')}>
                  Picked up
                </button>
              ) : (
                <button className="btn btn-primary" onClick={() => store.setStatus(o.id, 'delivered')}>
                  Delivered ✓
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
