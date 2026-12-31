import { useEffect, useRef, useState } from 'react'
import { streetOnly } from '../../geo'
import { etaLabel, ksh, orderTotal, subtotal, useStore, validPhone } from '../../store'
import { Icon } from '../../ui/Icon'
import { AppBar, Empty, useToast } from '../../ui/kit'
import { RouteMap } from '../../ui/Map'
import { SignInSheet } from '../../ui/SignIn'
import { AddressSheet } from './AddressSheet'
import type { CustomerNav } from './CustomerApp'

const TIPS = [0, 20, 50, 100]

export default function Checkout({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const lines = store.basketLines()
  const shop = store.shops.find((s) => s.id === store.basket.shopId)
  const p = store.profile

  const [name, setName] = useState(p.name)
  const [phone, setPhone] = useState(p.phone)
  const [note, setNote] = useState('')
  const [tip, setTip] = useState(20)
  const real = store.mode === 'real'
  // The shop decides: with a till it is paid there, without one it takes cash.
  const payment = shop?.mpesaTill ? 'mpesa_till' : 'cash'
  const [signIn, setSignIn] = useState(false)
  const sent = useRef(false)
  const [busy, setBusy] = useState(false)
  const [addrOpen, setAddrOpen] = useState(!p.landmark)
  const [tried, setTried] = useState(false)
  // The button is at the bottom and the fields are above it: bring the first mistake into view.
  const [missed, setMissed] = useState(0)
  useEffect(() => {
    if (missed) document.querySelector('.checkout .error, .checkout .has-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [missed])
  // One key per checkout: if "Place order" is tapped twice, the store returns the first order.
  const [idempotencyKey] = useState(() => `co-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)

  if (!shop || lines.length === 0) {
    return (
      <>
        <AppBar title="Checkout" onBack={nav.back} />
        <Empty icon="box" title="Nothing to check out" text="Your basket is empty." />
      </>
    )
  }

  const sub = subtotal(lines)
  const total = sub + shop.deliveryFee + tip
  const errors = {
    name: !name.trim() ? 'Add your name so the rider knows who to ask for' : '',
    phone: !validPhone(phone) ? 'Use a number like 0712 345 678' : '',
    landmark: p.landmark.trim().length < 5 ? 'Describe where the rider should come' : '',
  }
  const ok = !errors.name && !errors.phone && !errors.landmark

  const belowMin = sub < shop.minOrder
  const out = lines.filter((l) => store.items.find((i) => i.id === l.itemId)?.inStock === false)
  const place = () => {
    if (sent.current) return // second tap while the first is going through
    setTried(true)
    if (!ok) {
      if (errors.name || errors.phone) setMissed((n) => n + 1)
      else setAddrOpen(true)
      toast(errors.name || errors.phone || errors.landmark, 'bell')
      return
    }
    if (real && !store.user) return setSignIn(true) // everything typed here stays
    const customer = { ...p, name: name.trim(), phone: phone.replace(/\s/g, '') }
    if (real) {
      sent.current = true
      setBusy(true)
      store
        .placeLiveOrder({ customer, note, tip, payment, idempotencyKey })
        .then((order) => {
          const now = orderTotal(order)
          if (now !== total) toast(`Order ${order.id} sent. The price changed: it is now ${ksh(now)}`, 'bell')
          else toast(order.payment === 'cash' ? `Order ${order.id} sent to ${shop.owner}` : `Order ${order.id} is in. Now pay the shop`, 'check')
          nav.afterOrder(order.id)
        })
        .catch((e: Error) => {
          sent.current = false // same key: trying again cannot make a second order
          setBusy(false)
          toast(e.message, 'bell')
        })
      return
    }
    const order = store.placeOrder({ customer, note, tip, payment, idempotencyKey })
    if (order) {
      sent.current = true
      toast(order.payment === 'cash' ? `Order sent to ${shop.owner}` : 'Order is in. Now pay the shop', 'check')
      nav.afterOrder(order.id)
    }
  }

  return (
    <div className="page checkout">
      <AppBar title="Checkout" subtitle={shop.name} onBack={nav.back} />

      <section className="card">
        <div className="card-title">
          <Icon name="pin" />
          <h2>Delivery address</h2>
        </div>
        <RouteMap from={shop} to={store.here} shop={shop} riderProgress={null} className="checkout-map" pad={[40, 30]} />
        <button className={`address ${tried && errors.landmark ? 'has-error' : ''}`} onClick={() => setAddrOpen(true)}>
          <div className="grow">
            <b>
              {p.estate}
              {streetOnly(p.place, p.estate) ? <span className="muted"> · {streetOnly(p.place, p.estate)}</span> : null}
            </b>
            <small>{p.landmark || 'Add a landmark for the rider'}</small>
          </div>
          <span className="text-btn">Change</span>
        </button>
        <div className="eta-row">
          <Icon name="clock" size={18} />
          Arrives in about <b>{etaLabel(shop)}</b>
          <span className="muted"> · {shop.distanceKm} km by road</span>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="user" />
          <h2>Your details</h2>
        </div>
        <div className="form">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Faith Chebet" autoComplete="name" maxLength={80} />
            {tried && errors.name && <small className="error">{errors.name}</small>}
          </label>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" autoComplete="tel" />
            {(tried || phone.length >= 10) && errors.phone && <small className="error">{errors.phone}</small>}
          </label>
          <label className="field">
            <span>Note for {shop.owner} (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please pick ripe avocados" maxLength={300} />
          </label>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="heart" />
          <h2>Tip your rider</h2>
        </div>
        <p className="card-sub">100% goes to whoever brings your order.</p>
        <div className="tip-row">
          {TIPS.map((t) => (
            <button key={t} className={`tip ${tip === t ? 'on' : ''}`} onClick={() => setTip(t)} aria-pressed={tip === t}>
              {t === 0 ? 'No tip' : ksh(t)}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="wallet" />
          <h2>Payment</h2>
        </div>
        {payment === 'cash' ? (
          <div className="pay-opt">
            <span className="cash-logo">
              <Icon name="cash" size={20} />
            </span>
            <span className="grow">
              <b>Cash on delivery</b>
              <small>Cash only for now at this shop. Have {ksh(total)} ready when it arrives</small>
            </span>
          </div>
        ) : (
          <div className="pay-opt">
            <span className="mpesa-logo">M</span>
            <span className="grow">
              <b>M-Pesa to the shop's till {shop.mpesaTill}</b>
              <small>Next screen: pay {ksh(total)}, then send the code. {shop.owner} starts when the money is there</small>
            </span>
          </div>
        )}
      </section>

      <section className="card totals">
        <div className="row">
          <span>Items ({lines.reduce((n, l) => n + l.qty, 0)})</span>
          <span>{ksh(sub)}</span>
        </div>
        <div className="row">
          <span>Delivery</span>
          <span>{ksh(shop.deliveryFee)}</span>
        </div>
        {tip > 0 && (
          <div className="row">
            <span>Rider tip</span>
            <span>{ksh(tip)}</span>
          </div>
        )}
        <div className="row total">
          <span>Total</span>
          <span>{ksh(total)}</span>
        </div>
      </section>

      <div className="bottom-cta">
        {(!shop.isOpen || out.length > 0 || belowMin) && (
          <p className="notice">{!shop.isOpen ? `${shop.name} is closed right now.` : out.length > 0 ? `${out.map((l) => l.name).join(', ')} just sold out. Go back and take it out of the basket.` : `The smallest order here is ${ksh(shop.minOrder)}. Add a little more.`}</p>
        )}
        <button className="btn btn-primary btn-block btn-lg" onClick={place} disabled={busy || !shop.isOpen || belowMin || out.length > 0}>
          {busy ? 'Sending…' : real && !store.user ? 'Sign in and order' : 'Place order'}
          <span>{ksh(total)}</span>
        </button>
      </div>

      {signIn && <SignInSheet open start="up" onClose={() => setSignIn(false)} />}
      <AddressSheet open={addrOpen} onClose={() => setAddrOpen(false)} title="Delivery address" forOrder />
    </div>
  )
}
