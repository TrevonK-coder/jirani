import { useMemo, useRef, useState } from 'react'
import { streetOnly } from '../../geo'
import { clock, freeShopRiders, isActive, itemsLabel, ksh, orderTotal, paymentLabel, rankPool, statusLabel, subtotal, timeAgo, useStore, validPhone } from '../../store'
import type { Item, Order, OrderStatus, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import type { IconName } from '../../ui/Icon'
import { AppBar, CallLink, Empty, Segmented, Sheet, Switch, useToast } from '../../ui/kit'
import { CATEGORIES } from '../../ui/visuals'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { SignInGate, Waiting } from '../../ui/SignIn'
import { useBackCloses } from '../../ui/nav'
import { PassCard, PassSheet } from './DayPass'
import { needsPayment, riderPay } from '../../till'
import { OpenShopForm, SetupCard, ShopDetailsSheet } from './ShopSetup'
import { CheckPayment, MoneyBack, TillCard, TillSheet } from './Till'

type Tab = 'orders' | 'items' | 'riders'

export default function ShopApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  const real = store.mode === 'real'
  const SHOP_KEY = real ? 'jirani-real-shop' : 'jirani-my-shop'
  const [creating, setCreating] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [shopId, setShopId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SHOP_KEY)
    } catch {
      return null
    }
  })
  const [tab, setTab] = useState<Tab>('orders')
  const [passOpen, setPassOpen] = useState(false)
  const [tillOpen, setTillOpen] = useState(false)
  const toast = useToast()
  useBackCloses(creating, () => setCreating(false))
  // Real side: only this person's own shops. With just one, go straight in.
  const shop = store.myShops.find((s) => s.id === shopId) ?? (real && store.myShops.length === 1 ? store.myShops[0] : undefined)

  const pick = (id: string | null) => {
    remember(id)
    setTab('orders')
  }
  const remember = (id: string | null) => {
    try {
      if (id) localStorage.setItem(SHOP_KEY, id)
      else localStorage.removeItem(SHOP_KEY)
    } catch {
      /* ignore */
    }
    setShopId(id)
  }

  if (real && store.accountReady && !store.user)
    return (
      <SignInGate
        bar="Your shop"
        icon="store"
        title="Sell to your whole estate"
        text="Create an account, set up your shop, and accept orders on your phone."
        onBack={onExit}
      />
    )
  if (real && !store.accountReady)
    return (
      <div className="page login">
        <AppBar title="Your shop" onBack={onExit} />
        <Waiting />
      </div>
    )
  if (creating || (real && store.myShops.length === 0))
    return (
      <OpenShopForm
        onBack={() => (creating ? setCreating(false) : onExit())}
        onDone={(id) => {
          setCreating(false)
          remember(id) // keeps the tab: they may already be adding an item
        }}
      />
    )
  if (!shop) return <ShopLogin onPick={pick} onExit={onExit} onCreate={() => setCreating(true)} />

  const hasItems = store.items.some((i) => i.shopId === shop.id)
  const flip = async () => {
    if (!shop.isOpen && !hasItems) {
      toast('Add at least one item first', 'box')
      setTab('items')
      setAddOpen(true)
      return
    }
    // Daily-pass shops need today's pass to open; closing is always allowed.
    if (!shop.isOpen && !store.canOpen(shop.id)) return setPassOpen(true)
    const wasOpen = shop.isOpen
    if (await store.toggleShopOpen(shop.id)) toast(wasOpen ? 'Shop closed. No new orders' : 'Shop open. Orders will show here', 'store')
  }

  const newCount = store.orders.filter((o) => o.shopId === shop.id && o.status === 'placed').length
  const tabs: { id: Tab; label: string; icon: IconName; badge?: number }[] = [
    { id: 'orders', label: 'Orders', icon: 'receipt', badge: newCount },
    { id: 'items', label: 'Items', icon: 'box' },
    { id: 'riders', label: 'Riders', icon: 'users' },
  ]

  return (
    <div className="merchant has-tabs">
      <header className="m-head">
        <button className="icon-btn" onClick={() => (real && store.myShops.length === 1 ? onExit() : pick(null))} aria-label={real ? 'Back' : 'Switch shop'}>
          <Icon name="back" />
        </button>
        <div className="grow">
          <h1>{shop.name}</h1>
          <small>
            {shop.estate}
            {shop.mpesaTill ? ` · Till ${shop.mpesaTill}` : ''}
          </small>
        </div>
        <button className="icon-btn" onClick={() => setDetailsOpen(true)} aria-label="Shop details">
          <Icon name="edit" size={20} />
        </button>
        <div className={`open-toggle ${shop.isOpen ? 'on' : ''}`}>
          <span>{shop.isOpen ? 'Open' : 'Closed'}</span>
          <Switch
            on={shop.isOpen}
            onChange={() => void flip()}
            label="Shop open"
          />
        </div>
      </header>

      <div className="screen-anim" key={tab}>
        {tab === 'orders' && (
          <>
            {(real || !hasItems) && (
              <SetupCard
                shop={shop}
                onItems={() => {
                  setTab('items')
                  setAddOpen(true)
                }}
                onOpen={() => void flip()}
              />
            )}
            <TillCard shop={shop} onOpen={() => setTillOpen(true)} />
            {(hasItems || shop.plan === 'pass') && <PassCard shop={shop} onOpen={() => setPassOpen(true)} />}
            <OrdersTab shop={shop} />
          </>
        )}
        {tab === 'items' && (
          <>
            {hasItems && !shop.isOpen && real && <SetupCard shop={shop} onItems={() => setAddOpen(true)} onOpen={() => void flip()} />}
            <ItemsTab shop={shop} addOpen={addOpen} setAddOpen={setAddOpen} />
          </>
        )}
        {tab === 'riders' && <RidersTab shop={shop} />}
      </div>

      <ShopDetailsSheet
        shop={shop}
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        onTill={() => {
          setDetailsOpen(false)
          setTillOpen(true)
        }}
      />
      <TillSheet shop={shop} open={tillOpen} onClose={() => setTillOpen(false)} />
      <PassSheet shop={shop} open={passOpen} onClose={() => setPassOpen(false)} />

      <nav className="tabbar" aria-label="Shop">
        {tabs.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            <span className="tab-icon">
              <Icon name={t.icon} />
              {!!t.badge && <i className="count">{t.badge}</i>}
            </span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** Pick a shop: every made-up shop in the demo, your own shops on the real side. */
function ShopLogin({ onPick, onExit, onCreate }: { onPick: (id: string) => void; onExit: () => void; onCreate: () => void }) {
  const store = useStore()
  const real = store.mode === 'real'
  return (
    <div className="page login">
      <AppBar title={real ? 'Your shops' : 'Demo shops'} onBack={onExit} />
      <div className="login-hero">
        <div className="login-icon">
          <Icon name="store" size={30} />
        </div>
        <h2>Sell to your whole estate</h2>
        <p>Get orders on your phone, pack them, and send your own rider.</p>
      </div>
      {real ? <p className="demo-note">Choose a shop.</p> : <p className="demo-note">Demo: choose a made-up shop, or try opening a new one.</p>}
      <div className="pick-list">
        {store.myShops.map((s) => (
          <button key={s.id} className="pick" onClick={() => onPick(s.id)}>
            <span className="order-thumb" style={{ background: CATEGORIES[s.category].tint }}>
              {CATEGORIES[s.category].emoji}
            </span>
            <span className="grow">
              <b>{s.name}</b>
              <small>
                {s.owner} · {s.estate}
              </small>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        ))}
        {(!real || store.myShops.length < 3) && (
          <button className="btn btn-soft btn-block" onClick={onCreate}>
            <Icon name="plus" size={18} /> Open a new shop
          </button>
        )}
      </div>
    </div>
  )
}

// ---------------- Orders ----------------

function OrdersTab({ shop }: { shop: Shop }) {
  const store = useStore()
  const [view, setView] = useState<'new' | 'active' | 'done'>('new')
  const orders = store.orders.filter((o) => o.shopId === shop.id)
  // Orders the shop can act on first; the ones still to be paid after them.
  const fresh = orders.filter((o) => o.status === 'placed').sort((a, b) => Number(needsPayment(a)) - Number(needsPayment(b)))
  const back = orders.filter((o) => o.refund === 'due')
  const working = orders.filter((o) => isActive(o) && o.status !== 'placed')
  const done = orders.filter((o) => !isActive(o))

  const today = (t: number) => new Date(t).toDateString() === new Date().toDateString()
  const deliveredToday = orders.filter((o) => o.status === 'delivered' && today(o.updatedAt))
  const sales = deliveredToday.reduce((s, o) => s + subtotal(o.lines), 0)
  const mins = deliveredToday.map((o) => ((o.times.delivered ?? o.updatedAt) - o.createdAt) / 60000)
  const avg = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null

  const list = view === 'new' ? fresh : view === 'active' ? working : done

  return (
    <div className="page">
      <div className="kpis">
        <div className="kpi kpi-main">
          <small>Sales today</small>
          <b>{ksh(sales)}</b>
          <span>{deliveredToday.length} delivered</span>
        </div>
        <div className="kpi">
          <small>In progress</small>
          <b>{fresh.length + working.length}</b>
        </div>
        <div className="kpi">
          <small>Avg delivery</small>
          <b>{avg === null ? '–' : `${avg} min`}</b>
        </div>
      </div>

      <MoneyBack orders={back} />

      <div className="pad">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'new', label: <>New {fresh.length > 0 && <i className="seg-count">{fresh.length}</i>}</> },
            { value: 'active', label: <>Active {working.length > 0 && <i className="seg-count dim">{working.length}</i>}</> },
            { value: 'done', label: 'Done' },
          ]}
        />
      </div>

      {list.length === 0 ? (
        <Empty
          icon={view === 'new' ? 'bell' : view === 'active' ? 'bike' : 'receipt'}
          title={view === 'new' ? 'No new orders' : view === 'active' ? 'Nothing in progress' : 'No finished orders yet'}
          text={
            view === 'new'
              ? shop.isOpen
                ? 'New orders will appear here.'
                : shop.plan === 'pass'
                  ? 'Your shop is closed. Get today’s pass to start receiving orders.'
                  : 'Your shop is closed. Open it to start receiving orders.'
              : undefined
          }
        />
      ) : (
        <div className="m-orders">
          {list.map((o) => (view === 'done' ? <DoneRow key={o.id} order={o} /> : <MerchantOrder key={o.id} order={o} onAccepted={() => fresh.length <= 1 && setView('active')} />))}
        </div>
      )}
    </div>
  )
}

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  assigned: 'Waiting for rider to pick up',
  picked_up: 'Rider is delivering',
}

function MerchantOrder({ order, onAccepted }: { order: Order; onAccepted: () => void }) {
  const store = useStore()
  const toast = useToast()
  const riders = store.riders.filter((r) => r.shopId === order.shopId && !r.removed)
  const rider = store.riders.find((r) => r.id === order.riderId)
  const [packed, setPacked] = useState<Record<string, boolean>>({})
  const allPacked = order.lines.every((l) => packed[l.itemId])
  const isNew = order.status === 'placed'
  const till = order.payment === 'mpesa_till'
  const shop = store.shops.find((s) => s.id === order.shopId)!
  const noFreeRider = freeShopRiders(shop, store.riders, store.orders).length === 0
  const [cancelOpen, setCancelOpen] = useState(false)
  const [declineOpen, setDeclineOpen] = useState(false)
  // Who marks picked up and delivered: a rider with the app does it on their phone; otherwise the
  // shop does it here (it brings the order itself, or the rider has not joined with a code yet).
  const selfDelivery = order.dispatch === 'shop' && !rider && (order.status === 'assigned' || order.status === 'picked_up')
  const riderHasApp = !!rider && (store.mode === 'demo' || !!rider.joined)
  const best = order.status === 'accepted' && noFreeRider ? rankPool(shop, store.riders, store.orders)[0] : undefined

  return (
    <article className={`m-order ${isNew ? 'is-new' : ''}`}>
      <div className="m-order-head">
        <div className="grow">
          <div className="row-left">
            {isNew && <span className="new-pill">New</span>}
            <b>{order.customerName}</b>
          </div>
          <small>
            {order.id} · {timeAgo(order.createdAt)} · {itemsLabel(order.lines)}
          </small>
        </div>
        <div className="m-total">
          <b>{ksh(orderTotal(order))}</b>
          <small>{order.payment === 'cash' ? 'Cash' : 'M-Pesa'}</small>
          <span className={`pay-pill ${order.paymentStatus}`}>{paymentLabel(order)}</span>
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
        <div className="addr-mini note">
          <Icon name="note" size={18} />
          <span>“{order.note}”</span>
        </div>
      )}

      <ul className="pack-list">
        {order.lines.map((l) => (
          <li key={l.itemId}>
            {order.status === 'accepted' ? (
              <label className={packed[l.itemId] ? 'checked' : ''}>
                <input type="checkbox" checked={!!packed[l.itemId]} onChange={(e) => setPacked((p) => ({ ...p, [l.itemId]: e.target.checked }))} />
                <span className="check-box">
                  <Icon name="check" size={14} stroke={3} />
                </span>
                <ItemImage image={photoOf(l)} emoji={l.emoji} name={l.name} size="thumb" />
                <span className="grow">
                  <b>{l.qty}×</b> {l.name} <small>({l.unit})</small>
                </span>
                <span>{ksh(l.price * l.qty)}</span>
              </label>
            ) : (
              <div className="pack-row">
                <ItemImage image={photoOf(l)} emoji={l.emoji} name={l.name} size="thumb" />
                <span className="grow">
                  <b>{l.qty}×</b> {l.name} <small>({l.unit})</small>
                </span>
                <span>{ksh(l.price * l.qty)}</span>
              </div>
            )}
          </li>
        ))}
      </ul>

      {isNew && till && <CheckPayment order={order} onAccepted={onAccepted} onDecline={() => setDeclineOpen(true)} />}
      {isNew && !till && (
        <div className="m-actions">
          <CallLink phone={order.customerPhone} label="Call" />
          <button
            className="btn btn-soft danger"
            onClick={() => setDeclineOpen(true)}
          >
            Decline
          </button>
          <button
            className="btn btn-primary grow"
            onClick={async () => {
              if (!(await store.setStatus(order.id, 'accepted'))) return
              toast('Accepted. Start packing!', 'box')
              onAccepted()
            }}
          >
            Accept order
          </button>
        </div>
      )}

      {(order.status === 'accepted' || order.status === 'assigned') && (
        <div className="assign">
          <div className="row">
            <b>{order.status === 'assigned' ? 'Who brings it' : allPacked ? 'Packed! Who brings it?' : 'Who brings it?'}</b>
            <small>{order.status === 'accepted' && `${Object.values(packed).filter(Boolean).length}/${order.lines.length} packed`}</small>
          </div>
          <div className="rider-chips">
            {riders.map((r) => (
              <button
                key={r.id}
                className={`rider-chip ${r.id === order.riderId ? 'on' : ''}`}
                onClick={async () => {
                  if (await store.assignRider(order.id, r.id)) toast(`${r.name} is coming for the order`, 'bike')
                }}
              >
                <span className="avatar avatar-sm">{r.name[0]}</span>
                {r.name}
                <i className={`presence ${r.online ? 'on' : ''}`} title={r.online ? 'Online' : 'Offline'} />
              </button>
            ))}
            <button
              className={`rider-chip ${selfDelivery ? 'on' : ''}`}
              onClick={async () => {
                if (await store.deliverMyself(order.id)) toast('You bring this one yourself', 'store')
              }}
            >
              <span className="avatar avatar-sm">
                <Icon name="store" size={16} />
              </span>
              I'll bring it myself
            </button>
          </div>
          {riders.length === 0 && <small className="hint-text">Have a boda rider? Add them in the Riders tab.</small>}
          {best && (
            <button
              className="pool-offer"
              onClick={() => {
                const r = store.assignPool(order.id)
                if (r) toast(`${r.rider.name} from the Jirani pool is coming`, 'bike')
              }}
            >
              <span className="avatar avatar-sm">{best.rider.name[0]}</span>
              <span className="grow">
                <b>Your riders are busy. Send with {best.rider.name}?</b>
                <small>
                  Jirani pool rider · ★ {best.rider.rating} · {best.km} km away · about {best.mins} min
                </small>
              </span>
              <Icon name="chevronRight" size={18} />
            </button>
          )}
        </div>
      )}

      {till && rider && (order.status === 'assigned' || order.status === 'picked_up') && (
        <div className="collect">
          <Icon name="wallet" />
          <div className="grow">
            <b>
              You pay {rider.name} {ksh(riderPay(order))}
            </b>
            <small>
              Delivery {ksh(order.deliveryFee)}
              {order.tip ? ` + tip ${ksh(order.tip)}` : ''}. It came to your till, and {rider.name} collects nothing.
            </small>
          </div>
        </div>
      )}

      {riderHasApp && NEXT_LABEL[order.status] && (
        <div className="m-status">
          <span className="live-dot" />
          {NEXT_LABEL[order.status]}
          <span className="grow-right">
            <CallLink phone={rider.phone} label={rider.name} variant="round" />
          </span>
        </div>
      )}
      {order.dispatch !== 'pool' && (order.status === 'assigned' || order.status === 'picked_up') && (
        <div className="m-actions">
          {!riderHasApp && <CallLink phone={order.customerPhone} label="Call" />}
          <button
            className={riderHasApp ? 'text-btn' : 'btn btn-primary grow'}
            onClick={async () => {
              const next = order.status === 'assigned' ? 'picked_up' : 'delivered'
              if (await store.setStatus(order.id, next)) toast(next === 'picked_up' ? 'On the way. The customer can see it' : 'Delivered. Asante!', next === 'picked_up' ? 'bike' : 'check')
            }}
          >
            {order.status === 'assigned'
              ? riderHasApp
                ? `Mark picked up for ${rider.name}`
                : rider
                  ? `${rider.name} has left with it`
                  : "I'm on my way"
              : riderHasApp
                ? `Mark delivered for ${rider.name}`
                : order.payment === 'cash'
                  ? `Delivered, ${ksh(orderTotal(order))} received`
                  : 'Delivered'}
          </button>
        </div>
      )}
      {!isNew && (
        <div className="m-cancel">
          <button className="text-btn danger" onClick={() => setCancelOpen(true)}>
            Cancel this order
          </button>
        </div>
      )}
      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this order?">
        <p className="sheet-text">
          {order.customerName} will see it was cancelled. Call them first if you can.
          {till ? ` They paid ${ksh(orderTotal(order))} to your till, so you have to send it back from your own M-Pesa. Jirani can't.` : ''}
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
      <Sheet open={declineOpen} onClose={() => setDeclineOpen(false)} title="Decline this order?">
        <p className="sheet-text">
          {order.customerName} will see it was cancelled, and you can't take it back.
          {till && order.mpesaCode ? ` If ${ksh(orderTotal(order))} arrived, you have to send it back from your own M-Pesa. Jirani can't.` : ''}
        </p>
        <div className="sheet-actions">
          <button className="btn btn-soft" onClick={() => setDeclineOpen(false)}>
            Keep order
          </button>
          <button
            className="btn btn-danger"
            onClick={async () => {
              setDeclineOpen(false)
              if (await store.setStatus(order.id, 'cancelled')) toast('Order declined', 'close')
            }}
          >
            Yes, decline
          </button>
        </div>
      </Sheet>
    </article>
  )
}

function DoneRow({ order }: { order: Order }) {
  return (
    <div className="order-row">
      <span className={`order-thumb ${order.status === 'delivered' ? 'ok' : 'bad'}`}>
        <Icon name={order.status === 'delivered' ? 'check' : 'close'} size={20} stroke={2.5} />
      </span>
      <div className="grow">
        <b>{order.customerName}</b>
        <small>
          {order.id} · {itemsLabel(order.lines)} · {clock(order.updatedAt)}
        </small>
      </div>
      <div className="m-total">
        <b>{ksh(subtotal(order.lines))}</b>
        <small className={`status-text status-${order.status}`}>{statusLabel[order.status]}</small>
        {order.payment === 'mpesa_till' && order.status === 'delivered' && order.riderId && <small>rider: {ksh(riderPay(order))}</small>}
        {order.payment === 'mpesa_till' && order.status === 'cancelled' && <small>{paymentLabel(order)}</small>}
      </div>
    </div>
  )
}

// ---------------- Items ----------------

const MAX_PRICE = 1_000_000 // KSh; the database refuses more than 10 million
const EMOJIS = ['🥬', '🍅', '🧅', '🥕', '🥔', '🥑', '🍌', '🥭', '🍊', '🥩', '🍗', '🥛', '🍞', '🥚', '🌽', '🍚', '🧼', '🔥', '💧', '🔨', '💡', '🔌', '🧱', '📦']

function ItemsTab({ shop, addOpen, setAddOpen }: { shop: Shop; addOpen: boolean; setAddOpen: (v: boolean) => void }) {
  const store = useStore()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [sheetFor, setSheetFor] = useState<Item | null>(null)
  const [draft, setDraft] = useState('')

  const items = store.items.filter((i) => i.shopId === shop.id)
  const shown = items.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
  const sections = useMemo(() => [...new Set(shown.map((i) => i.section))], [shown])
  const outCount = items.filter((i) => !i.inStock).length

  const open = useRef<string | null>(null) // Enter also takes the field away, which counts as leaving it: save once
  const savePrice = async (it: Item) => {
    if (open.current !== it.id) return
    open.current = null
    setEditing(null)
    const n = Math.round(Number(draft))
    if (!draft.trim() || n === it.price) return
    if (!Number.isFinite(n) || n <= 0 || n > MAX_PRICE) return toast('Type a price in shillings, like 50', 'bell')
    if (await store.setPrice(it.id, n)) toast(`${it.name} is now ${ksh(n)}`)
  }

  return (
    <div className="page">
      <div className="pad items-top">
        <div className="search-input">
          <Icon name="search" size={20} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your items" aria-label="Search items" />
        </div>
        <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
          <Icon name="plus" size={18} /> Add
        </button>
      </div>
      <p className="hint-line">
        {items.length} {items.length === 1 ? 'item' : 'items'} · {outCount > 0 ? <b className="warn">{outCount} sold out</b> : 'all in stock'} · Tap a name or price to change it
      </p>

      {sections.map((sec) => (
        <section key={sec} className="inv-section">
          <h2 className="list-h">{sec}</h2>
          <div className="inv-list">
            {shown
              .filter((i) => i.section === sec)
              .map((it) => (
                <div key={it.id} className={`inv ${it.inStock ? '' : 'out'}`}>
                  <ItemImage image={photoOf(it)} emoji={it.emoji} name={it.name} className="line-pic" />
                  <div className="grow">
                    <button className="inv-name" onClick={() => setSheetFor(it)} aria-label={`Edit ${it.name}`}>
                      {it.name}
                    </button>
                    {editing === it.id ? (
                      <form
                        className="price-edit"
                        onSubmit={(e) => {
                          e.preventDefault()
                          void savePrice(it)
                        }}
                      >
                        <span>KSh</span>
                        <input autoFocus inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => void savePrice(it)} aria-label={`Price of ${it.name}`} />
                        <span>/ {it.unit}</span>
                      </form>
                    ) : (
                      <button
                        className="price-btn"
                        onClick={() => {
                          setDraft(String(it.price))
                          setEditing(it.id)
                          open.current = it.id
                        }}
                      >
                        {ksh(it.price)} / {it.unit} <Icon name="edit" size={14} />
                      </button>
                    )}
                  </div>
                  <div className="stock">
                    <small>{it.inStock ? 'Iko' : 'Imeisha'}</small>
                    <Switch on={it.inStock} onChange={() => store.toggleItem(it.id)} label={`${it.name} in stock`} />
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}
      {shown.length === 0 &&
        (items.length === 0 ? (
          <Empty icon="box" title="Nothing here yet" text="Add what you sell, with a price. Customers see it as soon as your shop is open." />
        ) : (
          <Empty icon="box" title="No items match" />
        ))}

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add an item">
        <ItemForm shop={shop} sections={[...new Set(items.map((i) => i.section))]} onDone={() => setAddOpen(false)} />
      </Sheet>
      <Sheet open={!!sheetFor} onClose={() => setSheetFor(null)} title="Change this item">
        {sheetFor && <ItemForm key={sheetFor.id} item={sheetFor} shop={shop} sections={[...new Set(items.map((i) => i.section))]} onDone={() => setSheetFor(null)} />}
      </Sheet>
    </div>
  )
}

/** Add a new item, or change or remove one that is there. */
function ItemForm({ item, shop, sections, onDone }: { item?: Item; shop: Shop; sections: string[]; onDone: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? String(item.price) : '')
  const [unit, setUnit] = useState(item?.unit ?? 'piece')
  const [section, setSection] = useState(item?.section ?? sections[0] ?? 'Other')
  const [emoji, setEmoji] = useState(item?.emoji ?? CATEGORIES[shop.category].emoji)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = name.trim().length > 1 && Number(price) > 0 && Number(price) <= MAX_PRICE && unit.trim()
  const save = async () => {
    setBusy(true)
    setError('')
    const d = { name: name.trim().slice(0, 80), price: Number(price), unit: unit.trim().slice(0, 30), section, emoji }
    try {
      if (item) await store.updateItem(item.id, d)
      else await store.addItem({ shopId: shop.id, ...d })
      toast(item ? `${d.name} saved` : `${d.name} added`)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
      <div className="form">
        <div className="field">
          <span>Picture</span>
          <div className="emoji-pick">
            {EMOJIS.map((e) => (
              <button key={e} className={emoji === e ? 'on' : ''} onClick={() => setEmoji(e)} aria-label={`Use ${e}`}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kales" maxLength={80} />
        </label>
        <div className="two">
          <label className="field">
            <span>Price (KSh)</span>
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 7))} inputMode="numeric" placeholder="50" />
          </label>
          <label className="field">
            <span>Per</span>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bunch, kg, piece" maxLength={30} />
          </label>
        </div>
        <div className="field">
          <span>Section</span>
          <div className="chips wrap">
            {[...new Set([...sections, 'Other'])].map((s) => (
              <button key={s} className={`chip ${section === s ? 'on' : ''}`} onClick={() => setSection(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        {Number(price) > MAX_PRICE && <p className="error">That price is too high. Check the zeros</p>}
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={!ok || busy} onClick={save}>
          {busy ? 'Saving…' : item ? 'Save' : 'Add item'}
        </button>
        {item &&
          (sure ? (
            <div className="sheet-actions">
              <button className="btn btn-soft" onClick={() => setSure(false)}>
                Keep it
              </button>
              <button
                className="btn btn-danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  if (await store.removeItem(item.id)) {
                    toast(`${item.name} removed`, 'trash')
                    onDone()
                  } else setBusy(false)
                }}
              >
                Yes, remove
              </button>
            </div>
          ) : (
            <button className="text-btn danger" onClick={() => setSure(true)}>
              Remove this item
            </button>
          ))}
      </div>
  )
}

// ---------------- Riders ----------------

function RidersTab({ shop }: { shop: Shop }) {
  const store = useStore()
  const toast = useToast()
  const real = store.mode === 'real'
  const riders = store.riders.filter((r) => r.shopId === shop.id && !r.removed)
  const [invite, setInvite] = useState<{ name: string; phone: string; code: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const showCode = async (r: { id: string; name: string; phone: string }) => {
    try {
      const code = await store.riderCode(r.id)
      if (code) setInvite({ name: r.name, phone: r.phone, code })
    } catch (e) {
      toast((e as Error).message, 'bell')
    }
  }
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [plate, setPlate] = useState('')
  const [removeId, setRemoveId] = useState<string | null>(null)

  const today = (t: number) => new Date(t).toDateString() === new Date().toDateString()
  const tripsToday = (id: string) => store.orders.filter((o) => o.riderId === id && o.status === 'delivered' && today(o.updatedAt)).length
  // Till orders only: the delivery fee and tip came to the shop's till. (Cash is settled at the door.)
  const owedToday = (id: string) =>
    store.orders.filter((o) => o.riderId === id && o.payment === 'mpesa_till' && o.status === 'delivered' && today(o.updatedAt)).reduce((s, o) => s + riderPay(o), 0)
  const onJob = (id: string) => store.orders.some((o) => o.riderId === id && (o.status === 'assigned' || o.status === 'picked_up'))
  const okNew = name.trim().length > 1 && validPhone(phone)
  const removing = riders.find((r) => r.id === removeId)

  return (
    <div className="page">
      <div className="explain">
        <Icon name="shield" size={22} />
        <p>
          <b>Your riders, your customers.</b> Only riders you add here can deliver your orders.
        </p>
      </div>

      <div className="rider-list">
        {riders.map((r) => (
          <div key={r.id} className="rider-item">
            <div className="avatar">
              {r.name[0]}
              <i className={`presence ${r.online ? 'on' : ''}`} />
            </div>
            <div className="grow">
              <b>{r.name}</b>
              <small>
                <span className="plate">{r.plate || 'No plate'}</span> · {r.online ? (onJob(r.id) ? 'On a delivery' : 'Online') : 'Offline'}
              </small>
              {real && !r.joined ? (
                <button className="text-btn" onClick={() => void showCode(r)}>
                  Not joined yet · get code
                </button>
              ) : (
                <small>{tripsToday(r.id)} deliveries today</small>
              )}
              {owedToday(r.id) > 0 && <small className="owed">You pay {r.name} {ksh(owedToday(r.id))} for today</small>}
            </div>
            <CallLink phone={r.phone} label={`Call ${r.name}`} variant="round" />
            <button className="round-btn" onClick={() => setRemoveId(r.id)} aria-label={`Remove ${r.name}`}>
              <Icon name="trash" size={18} />
            </button>
          </div>
        ))}
        {riders.length === 0 && <Empty icon="bike" title="No riders yet" text="Add the boda rider you trust, or bring orders yourself." />}
      </div>

      <div className="pad">
        <button className="btn btn-primary btn-block" onClick={() => setAddOpen(true)}>
          <Icon name="plus" size={18} /> Add a rider
        </button>
      </div>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add a rider">
        <div className="form">
          <label className="field">
            <span>Rider's name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kiprotich" />
          </label>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" />
            {phone.length >= 10 && !validPhone(phone) && <small className="error">Use a number like 0712 345 678</small>}
          </label>
          <label className="field">
            <span>Number plate (optional)</span>
            <input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="KMEX 123A" />
          </label>
          <p className="hint-text">
            {real ? 'You get a code to send them. They type it in on their own phone.' : 'On the real side, the rider joins with a code from the shop.'}
          </p>
          {error && <p className="error">{error}</p>}
          <button
            className="btn btn-primary btn-block"
            disabled={!okNew || busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              const who = { name: name.trim(), phone: phone.replace(/\s/g, '') }
              try {
                const code = await store.addRider({ shopId: shop.id, ...who, plate: plate.trim() })
                toast(`${who.name} added to your riders`, 'bike')
                setName('')
                setPhone('')
                setPlate('')
                setAddOpen(false)
                if (code) setInvite({ ...who, code })
              } catch (e) {
                setError((e as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Adding…' : 'Add rider'}
          </button>
        </div>
      </Sheet>

      <Sheet open={!!invite} onClose={() => setInvite(null)} title={`Code for ${invite?.name ?? ''}`}>
        {invite && (
          <div className="form">
            <p className="join-code" aria-label="Join code">
              {invite.code.slice(0, 4)}-{invite.code.slice(4)}
            </p>
            <p className="sheet-text">
              {invite.name} opens Jirani, creates an account, taps <b>I'm a boda rider</b> and types this code. It works once, for 7 days.
            </p>
            <a
              className="btn btn-primary btn-block"
              href={`https://wa.me/254${invite.phone.replace(/^\+?254|^0/, '')}?text=${encodeURIComponent(
                `Habari ${invite.name}! Join ${shop.name} on Jirani: open jirani.gladtobuild.tech, create an account, tap "I'm a boda rider" and type this code: ${invite.code.slice(0, 4)}-${invite.code.slice(4)}`,
              )}`}
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="message" size={18} /> Send on WhatsApp
            </a>
          </div>
        )}
      </Sheet>

      <Sheet open={!!removing} onClose={() => setRemoveId(null)} title={`Remove ${removing?.name ?? ''}?`}>
        <p className="sheet-text">They will stop getting {shop.name}'s orders. Past deliveries stay in your history.</p>
        <div className="sheet-actions">
          <button className="btn btn-soft" onClick={() => setRemoveId(null)}>
            Keep
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (removing) void store.removeRider(removing.id)
              setRemoveId(null)
            }}
          >
            Remove
          </button>
        </div>
      </Sheet>
    </div>
  )
}
