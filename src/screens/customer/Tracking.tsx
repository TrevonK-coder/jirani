import { useEffect, useState } from 'react'
import { freeShopRiders } from '../../dispatch'
import { streetOnly } from '../../geo'
import { clock, ksh, orderTotal, statusLabel, subtotal, useStore } from '../../store'
import type { OrderStatus } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, CallLink, Empty, Sheet, useToast } from '../../ui/kit'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { RouteMap, useRoute } from '../../ui/Map'
import { Waiting } from '../../ui/SignIn'
import type { CustomerNav } from './CustomerApp'

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Order sent' },
  { status: 'accepted', label: 'Shop is packing' },
  { status: 'assigned', label: 'Ready to leave the shop' },
  { status: 'picked_up', label: 'On the way' },
  { status: 'delivered', label: 'Delivered' },
]

const SUB: Record<OrderStatus, (shop: string) => string> = {
  placed: (s) => `${s} will confirm in a moment`,
  accepted: (s) => `${s} is packing your items`,
  assigned: (s) => `${s} is getting your order on the road`,
  picked_up: () => 'Your order is on the way. Keep your phone near.',
  delivered: () => 'Enjoy! Thank you for buying local.',
  cancelled: () => 'This order was cancelled.',
}

export default function Tracking({ orderId, nav }: { orderId: string; nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const [cancelOpen, setCancelOpen] = useState(false)
  const order = store.myOrders.find((o) => o.id === orderId)
  const shop = store.shops.find((s) => s.id === order?.shopId)
  const route = useRoute(shop ?? store.here, order?.pin ?? store.here)
  const now = useNow(order?.status === 'picked_up')
  if (!order || !shop)
    return (
      <>
        <AppBar title="Your order" onBack={nav.back} />
        {store.status !== 'ready' || !store.accountReady ? <Waiting /> : <Empty icon="receipt" title="Order not found" />}
      </>
    )

  const rider = store.riders.find((r) => r.id === order.riderId)
  const at = STEPS.findIndex((s) => s.status === order.status)
  const done = order.status === 'delivered'
  const cancelled = order.status === 'cancelled'

  // Arrival: packing + ride along the real road route. Once the rider leaves, count from pick-up.
  const ride = route?.mins ?? shop.rideMins ?? 10
  const leftAt = order.times.picked_up
  const etaFrom = leftAt ? leftAt + ride * 60000 : (order.times.accepted ?? order.createdAt) + (shop.prepMins + ride) * 60000
  const etaTo = etaFrom + (leftAt ? 5 : 10) * 60000
  // Rider position along the road: only simulated, so only in the demo. Real orders show the
  // route without a rider until we share the rider's GPS.
  const real = store.mode === 'real'
  const riderProgress =
    real ? null : order.status === 'assigned' ? 0 : order.status === 'picked_up' && leftAt ? Math.min(0.96, Math.max(0.03, (now - leftAt) / (ride * 60000))) : done ? 1 : null

  // Demo helper: moves the order forward as if the shop and rider acted.
  const advance = () => {
    const next: Partial<Record<OrderStatus, () => void>> = {
      placed: () => {
        if (order.paymentStatus === 'pending') toast('Waiting for the M-Pesa confirmation…', 'clock')
        else void store.setStatus(order.id, 'accepted')
      },
      accepted: () => {
        // Shop rider first; if none is free, the Jirani pool.
        const r = freeShopRiders(shop, store.riders, store.orders)[0]
        if (r) void store.assignRider(order.id, r.id)
        else if (store.assignPool(order.id)) toast(`${shop.owner}'s riders are busy. A Jirani rider is coming`, 'bike')
        else toast('No rider is free right now', 'bike')
      },
      assigned: () => void store.setStatus(order.id, 'picked_up'),
      picked_up: () => void store.setStatus(order.id, 'delivered'),
    }
    next[order.status]?.()
  }

  return (
    <div className="tracking">
      <div className="track-top">
        <AppBar transparent onBack={nav.back} right={<span className="order-code">{order.id}</span>} />
        {!cancelled && <RouteMap from={shop} to={order.pin} shop={shop} riderProgress={riderProgress} className="track-map" pad={[80, 70]} />}
      </div>

      <div className={`track-panel ${cancelled ? 'flat' : ''}`}>
        <div className="track-head">
          <div>
            <h1>{statusLabel[order.status]}</h1>
            <p>{SUB[order.status](shop.owner)}</p>
          </div>
          {!done && !cancelled && (
            <div className="eta-box">
              <small>Arriving</small>
              <b>{clock(etaFrom)}</b>
              <small>– {clock(etaTo)}</small>
            </div>
          )}
          {done && (
            <div className="done-badge">
              <Icon name="check" size={28} stroke={3} />
            </div>
          )}
        </div>

        {route && !cancelled && !done && (
          <p className="route-meta">
            <Icon name="bike" size={15} /> {route.km.toFixed(1)} km by road · about {route.mins} min ride{route.real ? '' : ' (estimate)'}
          </p>
        )}

        {!cancelled && (
          <div className="progress" aria-label={`Step ${at + 1} of ${STEPS.length}`}>
            {STEPS.slice(0, 4).map((s, i) => (
              <span key={s.status} className={i < at ? 'full' : i === at && !done ? 'now' : done ? 'full' : ''} />
            ))}
          </div>
        )}

        {rider && !done && !cancelled && (
          <div className="rider-row">
            <div className="avatar">{rider.name[0]}</div>
            <div className="grow">
              <b>{rider.name}</b>
              <small>
                {order.dispatch === 'pool' ? `Jirani rider${rider.rating ? ` · ★ ${rider.rating}` : ''}` : `${shop.owner}'s rider`}
                {rider.plate && (
                  <>
                    {' '}
                    · <span className="plate">{rider.plate}</span>
                  </>
                )}
              </small>
            </div>
            <a className="round-btn" href={`sms:${rider.phone}`} aria-label={`Message ${rider.name}`}>
              <Icon name="message" size={20} />
            </a>
            <CallLink phone={rider.phone} label={`Call ${rider.name}`} variant="round" />
          </div>
        )}

        {!rider && order.dispatch === 'shop' && !done && !cancelled && (order.status === 'assigned' || order.status === 'picked_up') && (
          <div className="rider-row">
            <div className="avatar">{shop.owner[0]}</div>
            <div className="grow">
              <b>{shop.owner}</b>
              <small>Brings your order in person</small>
            </div>
            <CallLink phone={shop.phone} label={`Call ${shop.owner}`} variant="round" />
          </div>
        )}

        {order.payment === 'mpesa_till' && order.paymentStatus === 'pending' && !cancelled && (
          <div className="pay-card">
            <span className="mpesa-logo">M</span>
            <div className="grow">
              <b>Check your phone</b>
              <small>
                Enter your M-Pesa PIN to pay {ksh(orderTotal(order))} to {shop.name}
                {shop.mpesaTill ? <> (till {shop.mpesaTill})</> : null}
              </small>
            </div>
            <span className="spinner" style={{ borderColor: 'var(--line)', borderTopColor: 'var(--mpesa)' }} />
          </div>
        )}
        {order.payment === 'mpesa_till' && (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded') && (
          <div className="pay-card paid">
            <span className="mpesa-logo">M</span>
            <div className="grow">
              <b>
                {order.paymentStatus === 'refunded' ? `${ksh(orderTotal(order))} refunded` : `Paid ${ksh(orderTotal(order))}`}
              </b>
              <small>M-Pesa confirmation {order.mpesaRef}</small>
            </div>
            <Icon name="check" size={20} stroke={2.5} />
          </div>
        )}
        {order.payment === 'cash' && !done && !cancelled && (
          <div className="pay-card cash">
            <span className="cash-logo">
              <Icon name="cash" size={20} />
            </span>
            <div className="grow">
              <b>Have {ksh(orderTotal(order))} ready</b>
              <small>Pay in cash when your order arrives</small>
            </div>
          </div>
        )}

        <h2 className="panel-h">Timeline</h2>
        <ol className="timeline">
          {STEPS.map((s, i) => {
            const t = order.times?.[s.status]
            const state = cancelled ? (t ? 'done' : 'todo') : i < at || done ? 'done' : i === at ? 'now' : 'todo'
            return (
              <li key={s.status} className={state}>
                <span className="tl-dot">{state === 'done' && <Icon name="check" size={12} stroke={3} />}</span>
                <span className="grow">{s.label}</span>
                <small>{clock(t)}</small>
              </li>
            )
          })}
          {cancelled && (
            <li className="bad">
              <span className="tl-dot">
                <Icon name="close" size={12} stroke={3} />
              </span>
              <span className="grow">Cancelled</span>
              <small>{clock(order.times?.cancelled)}</small>
            </li>
          )}
        </ol>

        <h2 className="panel-h">Your order</h2>
        <div className="mini-lines">
          {order.lines.map((l) => (
            <div key={l.itemId} className="row">
              <span>
                <span className="qty-tag">{l.qty}×</span> <ItemImage image={photoOf(l)} emoji={l.emoji} name={l.name} size="thumb" /> {l.name}
              </span>
              <span>{ksh(l.price * l.qty)}</span>
            </div>
          ))}
          <div className="row muted">
            <span>Items</span>
            <span>{ksh(subtotal(order.lines))}</span>
          </div>
          <div className="row muted">
            <span>Delivery</span>
            <span>{ksh(order.deliveryFee)}</span>
          </div>
          {order.tip > 0 && (
            <div className="row muted">
              <span>Rider tip</span>
              <span>{ksh(order.tip)}</span>
            </div>
          )}
          <div className="row total">
            <span>Total · {order.payment === 'cash' ? 'Cash' : 'M-Pesa'}</span>
            <span>{ksh(orderTotal(order))}</span>
          </div>
        </div>

        <div className="addr-mini">
          <Icon name="pin" size={18} />
          <span>
            <b>{order.estate}</b>
            {streetOnly(order.place, order.estate) ? ` · ${streetOnly(order.place, order.estate)}` : ''} · {order.landmark}
          </span>
        </div>
        {order.note && (
          <div className="addr-mini">
            <Icon name="note" size={18} />
            <span>{order.note}</span>
          </div>
        )}

        <div className="panel-actions">
          <CallLink phone={shop.phone} label={`Call ${shop.owner}`} />
          {order.status === 'placed' && (
            <button className="btn btn-soft danger" onClick={() => setCancelOpen(true)}>
              Cancel order
            </button>
          )}
        </div>

        {!done && !cancelled && real && <p className="hint-text">This screen updates by itself.</p>}
        {!done && !cancelled && !real && (
          <div className="demo-box">
            <span>
              <b>Demo mode</b>
              <small>See what happens next without switching phones</small>
            </span>
            <button className="btn btn-dark" onClick={advance}>
              Next step <Icon name="chevronRight" size={16} />
            </button>
          </div>
        )}
      </div>

      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this order?">
        <p className="sheet-text">
          {shop.owner} hasn't started packing yet, so you can still cancel for free.
          {order.paymentStatus === 'paid' ? ` Your ${ksh(orderTotal(order))} goes back to your M-Pesa.` : ''}
        </p>
        <div className="sheet-actions">
          <button className="btn btn-soft" onClick={() => setCancelOpen(false)}>
            Keep order
          </button>
          <button
            className="btn btn-danger"
            onClick={async () => {
              setCancelOpen(false)
              if (await store.setStatus(order.id, 'cancelled')) toast('Order cancelled', 'close')
            }}
          >
            Yes, cancel
          </button>
        </div>
      </Sheet>
    </div>
  )
}

/** Current time, ticking every 2 s while `on` (drives the rider along the route). */
function useNow(on: boolean) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(t)
  }, [on])
  return now
}
