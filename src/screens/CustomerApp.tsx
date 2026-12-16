import { useState } from 'react'
import { ksh, statusLabel, useStore } from '../store'
import type { OrderLine, PaymentMethod, Shop, ShopCategory } from '../types'
import { CallButton, OrderSummary, StatusSteps, TopBar, timeAgo } from './common'

type View = { name: 'shops' } | { name: 'shop'; shopId: string } | { name: 'checkout'; shopId: string } | { name: 'orders' } | { name: 'order'; orderId: string }

const CATEGORY: Record<ShopCategory, { label: string; emoji: string }> = {
  mboga: { label: 'Mama mboga', emoji: '🥬' },
  hardware: { label: 'Hardware', emoji: '🔨' },
  general: { label: 'Duka', emoji: '🏪' },
  butchery: { label: 'Butchery', emoji: '🥩' },
}

const PROFILE_KEY = 'jirani-customer'

export default function CustomerApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  const [view, setView] = useState<View>({ name: 'shops' })
  const [cart, setCart] = useState<Record<string, number>>({}) // itemId -> qty, one shop at a time
  const [cartShop, setCartShop] = useState<string | null>(null)

  const myOrders = store.orders // demo: one customer per phone
  const activeCount = myOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length

  const addToCart = (shopId: string, itemId: string, delta: number) => {
    let base = cart
    if (cartShop !== shopId) {
      // One basket = one shop = one rider trip. The shop page warns before this happens.
      base = {}
    }
    const qty = Math.max(0, (base[itemId] ?? 0) + delta)
    const next = { ...base, [itemId]: qty }
    if (qty === 0) delete next[itemId]
    setCart(next)
    setCartShop(shopId)
  }

  // ---------- Shop list ----------
  if (view.name === 'shops') {
    return (
      <div className="screen">
        <TopBar
          title="Shops near you"
          onBack={onExit}
          right={
            <button className="icon-btn" onClick={() => setView({ name: 'orders' })} aria-label="My orders">
              🧾{activeCount > 0 && <span className="badge">{activeCount}</span>}
            </button>
          }
        />
        <div className="list">
          {store.shops.map((shop) => (
            <ShopCard key={shop.id} shop={shop} onOpen={() => setView({ name: 'shop', shopId: shop.id })} />
          ))}
        </div>
      </div>
    )
  }

  // ---------- One shop ----------
  if (view.name === 'shop' || view.name === 'checkout') {
    const shop = store.shops.find((s) => s.id === view.shopId)!
    const items = store.items.filter((i) => i.shopId === shop.id)
    const inCart = cartShop === shop.id ? cart : {}
    const lines: OrderLine[] = items
      .filter((i) => inCart[i.id])
      .map((i) => ({ itemId: i.id, name: i.name, unit: i.unit, price: i.price, qty: inCart[i.id] }))
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0)

    if (view.name === 'checkout') {
      return (
        <Checkout
          shop={shop}
          lines={lines}
          onBack={() => setView({ name: 'shop', shopId: shop.id })}
          onPlaced={(orderId) => {
            setCart({})
            setCartShop(null)
            setView({ name: 'order', orderId })
          }}
        />
      )
    }

    return (
      <div className="screen">
        <TopBar title={shop.name} onBack={() => setView({ name: 'shops' })} />
        <div className="shop-head">
          <span>
            {CATEGORY[shop.category].emoji} {CATEGORY[shop.category].label} · {shop.estate}
          </span>
          <span>Delivery {ksh(shop.deliveryFee)}</span>
        </div>
        {!shop.isOpen && <p className="notice">This shop is closed right now.</p>}
        {cartShop && cartShop !== shop.id && Object.keys(cart).length > 0 && (
          <p className="notice">
            You have a basket at {store.shops.find((s) => s.id === cartShop)?.name}. Adding items here starts a new basket.
          </p>
        )}
        <div className="list">
          {items.map((item) => (
            <div key={item.id} className={`item ${item.inStock ? '' : 'out'}`}>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {ksh(item.price)} / {item.unit}
                </small>
              </div>
              {!item.inStock ? (
                <span className="pill">Imeisha</span>
              ) : inCart[item.id] ? (
                <div className="qty">
                  <button onClick={() => addToCart(shop.id, item.id, -1)}>−</button>
                  <span>{inCart[item.id]}</span>
                  <button onClick={() => addToCart(shop.id, item.id, 1)}>+</button>
                </div>
              ) : (
                <button className="btn btn-small" disabled={!shop.isOpen} onClick={() => addToCart(shop.id, item.id, 1)}>
                  Add
                </button>
              )}
            </div>
          ))}
        </div>
        {lines.length > 0 && (
          <div className="sticky-bar">
            <button className="btn btn-primary btn-block" onClick={() => setView({ name: 'checkout', shopId: shop.id })}>
              Checkout · {ksh(subtotal + shop.deliveryFee)}
            </button>
          </div>
        )}
      </div>
    )
  }

  // ---------- Orders ----------
  if (view.name === 'orders') {
    return (
      <div className="screen">
        <TopBar title="My orders" onBack={() => setView({ name: 'shops' })} />
        {myOrders.length === 0 && <p className="empty">No orders yet.</p>}
        <div className="list">
          {myOrders.map((o) => {
            const shop = store.shops.find((s) => s.id === o.shopId)
            return (
              <button key={o.id} className="card card-btn" onClick={() => setView({ name: 'order', orderId: o.id })}>
                <div className="row">
                  <strong>{shop?.name}</strong>
                  <span className={`pill pill-${o.status}`}>{statusLabel[o.status]}</span>
                </div>
                <small>
                  {o.id} · {timeAgo(o.createdAt)}
                </small>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // ---------- One order ----------
  const order = store.orders.find((o) => o.id === view.orderId)
  if (!order) return null
  const shop = store.shops.find((s) => s.id === order.shopId)!
  const rider = store.riders.find((r) => r.id === order.riderId)
  return (
    <div className="screen">
      <TopBar title={`Order ${order.id}`} onBack={() => setView({ name: 'orders' })} />
      <div className="card">
        <StatusSteps status={order.status} />
      </div>
      {rider && order.status !== 'delivered' && (
        <div className="card rider-card">
          <div>
            <strong>🏍️ {rider.name}</strong>
            <small>
              {shop.name}'s rider · {rider.plate}
            </small>
          </div>
          <CallButton phone={rider.phone} />
        </div>
      )}
      {order.payment === 'mpesa_till' && shop.mpesaTill && order.status !== 'delivered' && (
        <div className="card pay-card">
          <strong>Pay with M-Pesa</strong>
          <p>
            Lipa na M-Pesa → Buy Goods → Till <b>{shop.mpesaTill}</b>
          </p>
          <small>Show the confirmation SMS to the rider.</small>
        </div>
      )}
      <div className="card">
        <OrderSummary order={order} />
      </div>
      <div className="card">
        <div className="row">
          <span>
            <strong>{shop.name}</strong>
            <small>{shop.estate}</small>
          </span>
          <CallButton phone={shop.phone} label="Call shop" />
        </div>
      </div>
      {order.status === 'placed' && (
        <button className="link danger" onClick={() => store.setStatus(order.id, 'cancelled')}>
          Cancel order
        </button>
      )}
    </div>
  )
}

function ShopCard({ shop, onOpen }: { shop: Shop; onOpen: () => void }) {
  const c = CATEGORY[shop.category]
  return (
    <button className={`card card-btn shop-card ${shop.isOpen ? '' : 'closed'}`} onClick={onOpen}>
      <span className="shop-emoji">{c.emoji}</span>
      <span className="grow">
        <strong>{shop.name}</strong>
        <small>
          {c.label} · {shop.estate}
        </small>
      </span>
      <span className={`pill ${shop.isOpen ? 'pill-ok' : ''}`}>{shop.isOpen ? 'Open' : 'Closed'}</span>
    </button>
  )
}

function Checkout({ shop, lines, onBack, onPlaced }: { shop: Shop; lines: OrderLine[]; onBack: () => void; onPlaced: (id: string) => void }) {
  const store = useStore()
  const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}') as { name?: string; phone?: string; landmark?: string }
  const [name, setName] = useState(saved.name ?? '')
  const [phone, setPhone] = useState(saved.phone ?? '')
  const [landmark, setLandmark] = useState(saved.landmark ?? '')
  const [pin, setPin] = useState<{ lat: number; lng: number } | undefined>()
  const [pinMsg, setPinMsg] = useState('')
  const [payment, setPayment] = useState<PaymentMethod>(shop.mpesaTill ? 'mpesa_till' : 'cash')

  const phoneOk = /^(?:\+?254|0)[17]\d{8}$/.test(phone.replace(/\s/g, ''))
  const canSubmit = name.trim() && phoneOk && landmark.trim().length >= 5 && lines.length > 0

  const usePin = () => {
    if (!navigator.geolocation) return setPinMsg('Location not available on this phone.')
    setPinMsg('Finding you…')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPin({ lat: p.coords.latitude, lng: p.coords.longitude })
        setPinMsg('📍 Location added')
      },
      () => setPinMsg('Could not get location. The landmark is enough.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const submit = () => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name, phone, landmark }))
    const order = store.placeOrder({
      shopId: shop.id,
      customerName: name.trim(),
      customerPhone: phone.replace(/\s/g, ''),
      landmark: landmark.trim(),
      pin,
      lines,
      payment,
    })
    onPlaced(order.id)
  }

  const draft = { lines, deliveryFee: shop.deliveryFee, payment } as Parameters<typeof OrderSummary>[0]['order']

  return (
    <div className="screen">
      <TopBar title="Checkout" onBack={onBack} />
      <div className="card">
        <OrderSummary order={draft} />
      </div>

      <div className="card form">
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Faith" />
        </label>
        <label>
          Phone number
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="07XX XXX XXX" />
          {phone && !phoneOk && <small className="error">Enter a Safaricom/Airtel number like 0712 345 678</small>}
        </label>
        <label>
          Where should the rider come?
          <textarea
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            rows={3}
            placeholder="e.g. Elgon View, blue gate next to AIC church, 3rd house on the left"
          />
        </label>
        <button type="button" className="btn btn-ghost" onClick={usePin}>
          📍 Add my location
        </button>
        {pinMsg && <small>{pinMsg}</small>}
      </div>

      <div className="card form">
        <span className="label">Payment</span>
        {shop.mpesaTill && (
          <label className="radio">
            <input type="radio" checked={payment === 'mpesa_till'} onChange={() => setPayment('mpesa_till')} />
            M-Pesa (Till {shop.mpesaTill})
          </label>
        )}
        <label className="radio">
          <input type="radio" checked={payment === 'cash'} onChange={() => setPayment('cash')} />
          Cash on delivery
        </label>
      </div>

      <div className="sticky-bar">
        <button className="btn btn-primary btn-block" disabled={!canSubmit} onClick={submit}>
          Send order to {shop.owner}
        </button>
      </div>
    </div>
  )
}
