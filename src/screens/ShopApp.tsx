import { useState } from 'react'
import { ksh, statusLabel, useStore } from '../store'
import type { Order } from '../types'
import { CallButton, OrderSummary, TopBar, timeAgo } from './common'

const SHOP_KEY = 'jirani-my-shop'

export default function ShopApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  // Demo: pick which shop you are. Later this comes from login (phone number + OTP).
  const [shopId, setShopId] = useState<string | null>(() => localStorage.getItem(SHOP_KEY))
  const [tab, setTab] = useState<'orders' | 'items'>('orders')

  const shop = store.shops.find((s) => s.id === shopId)

  if (!shop) {
    return (
      <div className="screen">
        <TopBar title="Which shop are you?" onBack={onExit} />
        <p className="hint">Demo mode: pick a shop. In the real app the owner logs in with their phone number.</p>
        <div className="list">
          {store.shops.map((s) => (
            <button
              key={s.id}
              className="card card-btn"
              onClick={() => {
                localStorage.setItem(SHOP_KEY, s.id)
                setShopId(s.id)
              }}
            >
              <strong>{s.name}</strong>
              <small>{s.estate}</small>
            </button>
          ))}
        </div>
      </div>
    )
  }

  const orders = store.orders.filter((o) => o.shopId === shop.id)
  const active = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled')
  const done = orders.filter((o) => o.status === 'delivered' || o.status === 'cancelled')
  const todaySales = orders
    .filter((o) => o.status === 'delivered' && new Date(o.createdAt).toDateString() === new Date().toDateString())
    .reduce((s, o) => s + o.lines.reduce((a, l) => a + l.price * l.qty, 0), 0)

  return (
    <div className="screen">
      <TopBar
        title={shop.name}
        onBack={() => {
          localStorage.removeItem(SHOP_KEY)
          setShopId(null)
          onExit()
        }}
        right={
          <button className={`pill ${shop.isOpen ? 'pill-ok' : ''}`} onClick={() => store.toggleShopOpen(shop.id)}>
            {shop.isOpen ? 'Open' : 'Closed'}
          </button>
        }
      />

      <div className="stats">
        <div>
          <b>{active.length}</b>
          <small>Active orders</small>
        </div>
        <div>
          <b>{ksh(todaySales)}</b>
          <small>Sold today</small>
        </div>
      </div>

      <nav className="tabs">
        <button className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>
          Orders {active.length > 0 && <span className="badge">{active.length}</span>}
        </button>
        <button className={tab === 'items' ? 'on' : ''} onClick={() => setTab('items')}>
          My items
        </button>
      </nav>

      {tab === 'orders' ? (
        <div className="list">
          {active.length === 0 && <p className="empty">No new orders. They will show up here.</p>}
          {active.map((o) => (
            <ShopOrder key={o.id} order={o} />
          ))}
          {done.length > 0 && <h3 className="section">Finished</h3>}
          {done.slice(0, 10).map((o) => (
            <div key={o.id} className="card muted">
              <div className="row">
                <span>
                  {o.id} · {o.customerName}
                </span>
                <span className={`pill pill-${o.status}`}>{statusLabel[o.status]}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ItemsEditor shopId={shop.id} />
      )}
    </div>
  )
}

function ShopOrder({ order }: { order: Order }) {
  const store = useStore()
  const riders = store.riders.filter((r) => r.shopId === order.shopId)
  const rider = riders.find((r) => r.id === order.riderId)

  return (
    <div className="card order-card">
      <div className="row">
        <strong>
          {order.id} · {order.customerName}
        </strong>
        <span className={`pill pill-${order.status}`}>{statusLabel[order.status]}</span>
      </div>
      <small>{timeAgo(order.createdAt)}</small>
      <p className="landmark">📍 {order.landmark}</p>
      <OrderSummary order={order} />

      <div className="actions">
        <CallButton phone={order.customerPhone} label="Call customer" />
        {order.status === 'placed' && (
          <>
            <button className="btn btn-ghost danger" onClick={() => store.setStatus(order.id, 'cancelled')}>
              Decline
            </button>
            <button className="btn btn-primary" onClick={() => store.setStatus(order.id, 'accepted')}>
              Accept
            </button>
          </>
        )}
      </div>

      {(order.status === 'accepted' || order.status === 'assigned') && (
        <div className="assign">
          <span className="label">{rider ? 'Rider' : 'Give to your rider:'}</span>
          <div className="chips">
            {riders.map((r) => (
              <button key={r.id} className={`chip ${r.id === order.riderId ? 'on' : ''}`} onClick={() => store.assignRider(order.id, r.id)}>
                🏍️ {r.name}
              </button>
            ))}
          </div>
          {riders.length === 0 && <small>You have no riders yet. Add one in settings (coming soon).</small>}
        </div>
      )}
    </div>
  )
}

function ItemsEditor({ shopId }: { shopId: string }) {
  const store = useStore()
  const items = store.items.filter((i) => i.shopId === shopId)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const save = (itemId: string) => {
    const n = Number(draft)
    if (Number.isFinite(n) && n > 0) store.setPrice(itemId, Math.round(n))
    setEditing(null)
  }

  return (
    <div className="list">
      <p className="hint">Tap the switch when something runs out. Tap the price to change it.</p>
      {items.map((item) => (
        <div key={item.id} className={`item ${item.inStock ? '' : 'out'}`}>
          <div>
            <strong>{item.name}</strong>
            {editing === item.id ? (
              <form
                className="price-edit"
                onSubmit={(e) => {
                  e.preventDefault()
                  save(item.id)
                }}
              >
                <span>KSh</span>
                <input autoFocus inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={`Price of ${item.name}`} />
                <span>/ {item.unit}</span>
                <button className="btn btn-small" type="submit">
                  Save
                </button>
              </form>
            ) : (
              <button
                className="link price"
                onClick={() => {
                  setDraft(String(item.price))
                  setEditing(item.id)
                }}
              >
                {ksh(item.price)} / {item.unit} ✏️
              </button>
            )}
          </div>
          <button className={`switch ${item.inStock ? 'on' : ''}`} onClick={() => store.toggleItem(item.id)}>
            {item.inStock ? 'Iko' : 'Imeisha'}
          </button>
        </div>
      ))}
    </div>
  )
}
