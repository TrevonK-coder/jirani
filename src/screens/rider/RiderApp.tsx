import { useState } from 'react'
import { clock, ksh, orderTotal, useStore } from '../../store'
import type { Order } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, CallLink, Empty, Switch, useToast } from '../../ui/kit'
import { CATEGORIES } from '../../ui/visuals'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { RouteMap } from '../../ui/Map'
import { streetOnly } from '../../geo'
import { DirectionsButton } from '../../ui/Directions'
import { SignInGate, Waiting } from '../../ui/SignIn'
import { useBackCloses } from '../../ui/nav'
import { riderPay } from '../../till'


export default function RiderApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  const toast = useToast()
  const real = store.mode === 'real'
  const RIDER_KEY = real ? 'jirani-real-rider' : 'jirani-me-rider'
  const [joining, setJoining] = useState(false)
  const [riderId, setRiderId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(RIDER_KEY)
    } catch {
      return null
    }
  })
  const pick = (id: string | null) => {
    try {
      if (id) localStorage.setItem(RIDER_KEY, id)
      else localStorage.removeItem(RIDER_KEY)
    } catch {
      /* ignore */
    }
    setRiderId(id)
  }
  useBackCloses(joining, () => setJoining(false))
  // Real side: only the places this person holds. With just one, go straight in.
  const rider = store.myRiders.find((r) => r.id === riderId) ?? (real && store.myRiders.length === 1 ? store.myRiders[0] : undefined)

  if (real && store.accountReady && !store.user)
    return (
      <SignInGate
        bar="Rider"
        icon="bike"
        hero="rider-hero"
        title="Deliver for your shop"
        text="Create an account, then type the code your shop gives you."
        onBack={onExit}
      />
    )
  if (real && !store.accountReady)
    return (
      <div className="page login">
        <AppBar title="Rider" onBack={onExit} />
        <Waiting />
      </div>
    )
  if (real && (joining || store.myRiders.length === 0)) return <JoinShop onBack={() => (joining ? setJoining(false) : onExit())} onDone={() => setJoining(false)} />

  if (!rider) {
    return (
      <div className="page login">
        <AppBar title={real ? 'Your shops' : 'Demo riders'} onBack={onExit} />
        <div className="login-hero rider-hero">
          <div className="login-icon">
            <Icon name="bike" size={30} />
          </div>
          <h2>Deliver for your shop</h2>
          <p>Get trips from the shop you ride for, plus every tip.</p>
        </div>
        <p className="demo-note">{real ? 'Choose who you ride for now.' : 'Demo: choose a made-up rider.'}</p>
        <div className="pick-list">
          {store.myRiders.map((r) => {
            const shop = store.shops.find((s) => s.id === r.shopId)
            return (
              <button key={r.id} className="pick" onClick={() => pick(r.id)}>
                <span className="avatar">{r.name[0]}</span>
                <span className="grow">
                  <b>{r.name}</b>
                  <small>
                    {shop ? `Rides for ${shop.name}` : `Jirani pool${r.rating ? ` · ★ ${r.rating}` : ''}`}
                    {r.plate ? ` · ${r.plate}` : ''}
                  </small>
                </span>
                <Icon name="chevronRight" size={18} />
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Pool riders don't belong to a shop: they take jobs from any shop whose riders are busy.
  const shop = store.shops.find((s) => s.id === rider.shopId)
  const boss = shop ? shop.owner : 'a shop'
  const mine = store.orders.filter((o) => o.riderId === rider.id)
  const jobs = mine.filter((o) => o.status === 'assigned' || o.status === 'picked_up')
  const today = (t: number) => new Date(t).toDateString() === new Date().toDateString()
  const doneToday = mine.filter((o) => o.status === 'delivered' && today(o.updatedAt))
  const earnings = doneToday.reduce((s, o) => s + o.deliveryFee + (o.tip || 0), 0)
  const tips = doneToday.reduce((s, o) => s + (o.tip || 0), 0)

  return (
    <div className="rider-app">
      <header className={`r-head ${rider.online ? 'on' : ''}`}>
        <div className="r-top">
          <button className="icon-btn" onClick={() => (real && store.myRiders.length === 1 ? onExit() : pick(null))} aria-label={real ? 'Back' : 'Switch rider'}>
            <Icon name="back" />
          </button>
          <div className="grow">
            <small>Riding for</small>
            <b>{shop ? shop.name : 'Jirani pool'}</b>
          </div>
          {real && (
            <button className="icon-btn" onClick={() => setJoining(true)} aria-label="Ride for another shop too">
              <Icon name="plus" />
            </button>
          )}
          <div className="avatar">{rider.name[0]}</div>
        </div>
        <div className="r-status">
          <div>
            <h1>{rider.online ? "You're online" : "You're offline"}</h1>
            <p>{rider.online ? (shop ? `${shop.owner} can send you deliveries` : 'Shops near you can send you deliveries') : 'Go online to get deliveries'}</p>
          </div>
          <Switch
            on={rider.online}
            onChange={async () => {
              const was = rider.online
              if (await store.toggleRiderOnline(rider.id)) toast(was ? 'You are offline' : 'You are online', 'power')
            }}
            label="Online"
          />
        </div>
        <div className="earn">
          <div>
            <small>Today's earnings</small>
            <b>{ksh(earnings)}</b>
          </div>
          <div>
            <small>Trips</small>
            <b>{doneToday.length}</b>
          </div>
          <div>
            <small>Tips</small>
            <b>{ksh(tips)}</b>
          </div>
        </div>
      </header>

      <div className="page">
        <h2 className="list-h">{jobs.length ? `Current deliveries (${jobs.length})` : 'Current delivery'}</h2>
        {jobs.length === 0 ? (
          <Empty icon="bike" title="No deliveries right now" text={rider.online ? `When ${boss} sends you an order, it shows here.` : 'You are offline.'} />
        ) : (
          jobs.map((o) => <Job key={o.id} order={o} />)
        )}

        {doneToday.length > 0 && (
          <>
            <h2 className="list-h">Completed today</h2>
            <div className="order-list">
              {doneToday.map((o) => (
                <div key={o.id} className="order-row">
                  <span className="order-thumb ok">
                    <Icon name="check" size={20} stroke={2.5} />
                  </span>
                  <div className="grow">
                    <b>{o.customerName}</b>
                    <small>
                      {o.estate} · {clock(o.times.delivered)}
                    </small>
                  </div>
                  <div className="m-total">
                    <b>+{ksh(o.deliveryFee + (o.tip || 0))}</b>
                    {o.tip > 0 && <small>incl. {ksh(o.tip)} tip</small>}
                    {o.payment === 'mpesa_till' && <small>from the shop</small>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** Real riders join a shop with the one-time code its owner gives them. */
function JoinShop({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clean = code.replace(/[^0-9a-z]/gi, '')
  const join = async () => {
    setBusy(true)
    setError('')
    try {
      await store.joinShop(clean)
      toast("You're in. Deliveries will show here", 'bike')
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="page login">
      <AppBar title="Join a shop" onBack={onBack} />
      <div className="login-hero rider-hero">
        <div className="login-icon">
          <Icon name="bike" size={30} />
        </div>
        <h2>Type your shop's code</h2>
        <p>The shop owner gets it in Riders → Add a rider. It has 8 letters and numbers.</p>
      </div>
      <form
        className="form pad setup-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && clean.length === 8) void join()
        }}
      >
        <label className="field">
          <span>Code</span>
          <input
            className="code-input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 11))}
            placeholder="A1B2-C3D4"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-block" type="submit" disabled={busy || clean.length !== 8}>
          <Icon name="bike" size={18} /> {busy ? 'Checking…' : 'Join this shop'}
        </button>
      </form>
    </div>
  )
}

function Job({ order }: { order: Order }) {
  const store = useStore()
  const toast = useToast()
  const shop = store.shops.find((s) => s.id === order.shopId)
  if (!shop) return null
  const pickedUp = order.status === 'picked_up'
  const cash = order.payment === 'cash'

  const target = pickedUp ? order.pin : { lat: shop.lat, lng: shop.lng }

  return (
    <article className="job">
      <RouteMap from={shop} to={order.pin} shop={shop} riderProgress={null} className="job-map" pad={[30, 30]} />
      <ol className="job-steps">
        <li className={pickedUp ? 'done' : 'now'}>
          <span className="js-dot">{pickedUp ? <Icon name="check" size={14} stroke={3} /> : 1}</span>
          <div className="grow">
            <small>Pick up from</small>
            <b>
              {CATEGORIES[shop.category].emoji} {shop.name}
            </b>
            <small>{shop.estate}</small>
          </div>
          {!pickedUp && <CallLink phone={shop.phone} label={`Call ${shop.owner}`} variant="round" />}
        </li>
        <li className={pickedUp ? 'now' : ''}>
          <span className="js-dot">2</span>
          <div className="grow">
            <small>Deliver to</small>
            <b>{order.customerName}</b>
            <small>
              {order.estate}
              {streetOnly(order.place, order.estate) ? ` · ${streetOnly(order.place, order.estate)}` : ''} · {order.landmark}
            </small>
          </div>
          <CallLink phone={order.customerPhone} label={`Call ${order.customerName}`} variant="round" />
        </li>
      </ol>

      {order.note && (
        <div className="addr-mini note">
          <Icon name="note" size={18} />
          <span>“{order.note}”</span>
        </div>
      )}

      <div className="job-items">
        {order.lines.map((l) => (
          <span key={l.itemId} className="job-chip">
            <ItemImage image={photoOf(l)} emoji={l.emoji} name={l.name} size="thumb" /> {l.qty}× {l.name}
          </span>
        ))}
      </div>

      <div className={`collect ${cash ? 'cash' : ''}`}>
        <Icon name={cash ? 'cash' : 'wallet'} />
        <div className="grow">
          <b>{cash ? `Collect ${ksh(orderTotal(order))} cash` : 'Already paid. Collect nothing'}</b>
          <small>
            {cash
              ? 'Count it before handing over'
              : `${shop.owner} pays you ${ksh(riderPay(order))}: delivery ${ksh(order.deliveryFee)}${order.tip ? ` + tip ${ksh(order.tip)}` : ''}`}
          </small>
        </div>
      </div>

      <div className="job-actions">
        <DirectionsButton to={target} toLabel={pickedUp ? `${order.customerName}'s drop-off` : shop.name} ariaLabel={pickedUp ? 'Directions to the customer' : 'Directions to the shop'}>
          <Icon name="navigation" size={18} /> {pickedUp ? 'To customer' : 'To shop'}
        </DirectionsButton>
        {!pickedUp ? (
          <button
            className="btn btn-primary btn-lg grow"
            onClick={async () => {
              if (await store.setStatus(order.id, 'picked_up')) toast('Picked up. Customer notified', 'bike')
            }}
          >
            I've picked it up
          </button>
        ) : (
          <button
            className="btn btn-primary btn-lg grow"
            onClick={async () => {
              if (await store.setStatus(order.id, 'delivered')) toast(cash ? `Delivered! +${ksh(riderPay(order))}` : `Delivered! ${shop.owner} pays you ${ksh(riderPay(order))}`, 'check')
            }}
          >
            <Icon name="check" size={20} stroke={2.5} /> Mark as delivered
          </button>
        )}
      </div>
    </article>
  )
}
