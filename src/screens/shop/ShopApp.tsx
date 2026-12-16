import { useMemo, useState } from 'react'
import { streetOnly } from '../../geo'
import { clock, freeShopRiders, isActive, itemCount, ksh, orderTotal, paymentLabel, rankPool, statusLabel, subtotal, timeAgo, useStore, validPhone } from '../../store'
import type { Item, Order, OrderStatus, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import type { IconName } from '../../ui/Icon'
import { AppBar, CallLink, Empty, Segmented, Sheet, Switch, useToast } from '../../ui/kit'
import { CATEGORIES } from '../../ui/visuals'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { PassCard, PassSheet } from './DayPass'

const SHOP_KEY = 'jirani-my-shop'
type Tab = 'orders' | 'items' | 'riders'

export default function ShopApp({ onExit }: { onExit: () => void }) {
  const store = useStore()
  const [shopId, setShopId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SHOP_KEY)
    } catch {
      return null
    }
  })
  const [tab, setTab] = useState<Tab>('orders')
  const [passOpen, setPassOpen] = useState(false)
  const toast = useToast()
  const shop = store.shops.find((s) => s.id === shopId)

  const pick = (id: string | null) => {
    try {
      if (id) localStorage.setItem(SHOP_KEY, id)
      else localStorage.removeItem(SHOP_KEY)
    } catch {
      /* ignore */
    }
    setShopId(id)
    setTab('orders')
  }

  if (!shop) return <ShopLogin onPick={pick} onExit={onExit} />

  const newCount = store.orders.filter((o) => o.shopId === shop.id && o.status === 'placed').length
  const tabs: { id: Tab; label: string; icon: IconName; badge?: number }[] = [
    { id: 'orders', label: 'Orders', icon: 'receipt', badge: newCount },
    { id: 'items', label: 'Items', icon: 'box' },
    { id: 'riders', label: 'Riders', icon: 'users' },
  ]

  return (
    <div className="merchant has-tabs">
      <header className="m-head">
        <button className="icon-btn" onClick={() => pick(null)} aria-label="Switch shop">
          <Icon name="back" />
        </button>
        <div className="grow">
          <h1>{shop.name}</h1>
          <small>
            {shop.estate} · Till {shop.mpesaTill ?? 'not set'}
          </small>
        </div>
        <div className={`open-toggle ${shop.isOpen ? 'on' : ''}`}>
          <span>{shop.isOpen ? 'Open' : 'Closed'}</span>
          <Switch
            on={shop.isOpen}
            onChange={() => {
              // Daily-pass shops need today's pass to open; closing is always allowed.
              if (!shop.isOpen && !store.canOpen(shop.id)) setPassOpen(true)
              else {
                store.toggleShopOpen(shop.id)
                toast(shop.isOpen ? 'Shop closed. No new orders' : 'Shop open', 'store')
              }
            }}
            label="Shop open"
          />
        </div>
      </header>

      <div className="screen-anim" key={tab}>
        {tab === 'orders' && (
          <>
            <PassCard shop={shop} onOpen={() => setPassOpen(true)} />
            <OrdersTab shop={shop} />
          </>
        )}
        {tab === 'items' && <ItemsTab shop={shop} />}
        {tab === 'riders' && <RidersTab shop={shop} />}
      </div>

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

function ShopLogin({ onPick, onExit }: { onPick: (id: string) => void; onExit: () => void }) {
  const store = useStore()
  return (
    <div className="page login">
      <AppBar title="Shop login" onBack={onExit} />
      <div className="login-hero">
        <div className="login-icon">
          <Icon name="store" size={30} />
        </div>
        <h2>Sell to your whole estate</h2>
        <p>Get orders on your phone, pack them, and send your own rider.</p>
      </div>
      <p className="demo-note">Demo: choose a shop. The real app logs owners in with their phone number.</p>
      <div className="pick-list">
        {store.shops.map((s) => (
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
      </div>
    </div>
  )
}

// ---------------- Orders ----------------

function OrdersTab({ shop }: { shop: Shop }) {
  const store = useStore()
  const [view, setView] = useState<'new' | 'active' | 'done'>('new')
  const orders = store.orders.filter((o) => o.shopId === shop.id)
  const fresh = orders.filter((o) => o.status === 'placed')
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
          {list.map((o) => (view === 'done' ? <DoneRow key={o.id} order={o} /> : <MerchantOrder key={o.id} order={o} />))}
        </div>
      )}
    </div>
  )
}

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  assigned: 'Waiting for rider to pick up',
  picked_up: 'Rider is delivering',
}

function MerchantOrder({ order }: { order: Order }) {
  const store = useStore()
  const toast = useToast()
  const riders = store.riders.filter((r) => r.shopId === order.shopId)
  const rider = store.riders.find((r) => r.id === order.riderId)
  const [packed, setPacked] = useState<Record<string, boolean>>({})
  const allPacked = order.lines.every((l) => packed[l.itemId])
  const isNew = order.status === 'placed'
  const waitingPay = order.paymentStatus === 'pending'
  const shop = store.shops.find((s) => s.id === order.shopId)!
  const noFreeRider = freeShopRiders(shop, store.riders, store.orders).length === 0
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
            {order.id} · {timeAgo(order.createdAt)} · {itemCount(order.lines)} items
          </small>
        </div>
        <div className="m-total">
          <b>{ksh(orderTotal(order))}</b>
          <small>{order.payment === 'cash' ? 'Cash' : 'M-Pesa'}</small>
          <span className={`pay-pill ${order.paymentStatus}`}>{paymentLabel[order.paymentStatus]}</span>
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

      {isNew && (
        <div className="m-actions">
          <CallLink phone={order.customerPhone} label="Call" />
          <button
            className="btn btn-soft danger"
            onClick={() => {
              store.setStatus(order.id, 'cancelled')
              toast(order.paymentStatus === 'paid' ? `Declined. ${ksh(orderTotal(order))} goes back to the customer` : 'Order declined', 'close')
            }}
          >
            Decline
          </button>
          <button
            className="btn btn-primary grow"
            disabled={waitingPay}
            onClick={() => {
              store.setStatus(order.id, 'accepted')
              toast('Accepted. Start packing!', 'box')
            }}
          >
            {waitingPay ? 'Waiting for M-Pesa…' : 'Accept order'}
          </button>
        </div>
      )}

      {(order.status === 'accepted' || order.status === 'assigned') && (
        <div className="assign">
          <div className="row">
            <b>{rider ? 'Rider' : allPacked ? 'Packed! Send it with:' : 'Send with your rider'}</b>
            <small>{order.status === 'accepted' && `${Object.values(packed).filter(Boolean).length}/${order.lines.length} packed`}</small>
          </div>
          <div className="rider-chips">
            {riders.map((r) => (
              <button
                key={r.id}
                className={`rider-chip ${r.id === order.riderId ? 'on' : ''}`}
                onClick={() => {
                  store.assignRider(order.id, r.id)
                  toast(`${r.name} is coming for the order`, 'bike')
                }}
              >
                <span className="avatar avatar-sm">{r.name[0]}</span>
                {r.name}
                <i className={`presence ${r.online ? 'on' : ''}`} title={r.online ? 'Online' : 'Offline'} />
              </button>
            ))}
          </div>
          {riders.length === 0 && <small className="hint-text">Add a rider in the Riders tab, or use the Jirani pool.</small>}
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

      {NEXT_LABEL[order.status] && (
        <div className="m-status">
          <span className="live-dot" />
          {NEXT_LABEL[order.status]}
          {rider && (
            <span className="grow-right">
              <CallLink phone={rider.phone} label={rider.name} variant="round" />
            </span>
          )}
        </div>
      )}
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
          {order.id} · {itemCount(order.lines)} items · {clock(order.updatedAt)}
        </small>
      </div>
      <div className="m-total">
        <b>{ksh(subtotal(order.lines))}</b>
        <small className={`status-text status-${order.status}`}>{statusLabel[order.status]}</small>
      </div>
    </div>
  )
}

// ---------------- Items ----------------

const EMOJIS = ['🥬', '🍅', '🧅', '🥕', '🥔', '🥑', '🍌', '🥭', '🍊', '🥩', '🍗', '🥛', '🍞', '🥚', '🌽', '🍚', '🧼', '🔥', '💧', '🔨', '💡', '🔌', '🧱', '📦']

function ItemsTab({ shop }: { shop: Shop }) {
  const store = useStore()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const items = store.items.filter((i) => i.shopId === shop.id)
  const shown = items.filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
  const sections = useMemo(() => [...new Set(shown.map((i) => i.section))], [shown])
  const outCount = items.filter((i) => !i.inStock).length

  const savePrice = (it: Item) => {
    const n = Math.round(Number(draft))
    if (Number.isFinite(n) && n > 0 && n !== it.price) {
      store.setPrice(it.id, n)
      toast(`${it.name} is now ${ksh(n)}`)
    }
    setEditing(null)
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
        {items.length} items · {outCount > 0 ? <b className="warn">{outCount} sold out</b> : 'all in stock'} · Tap a price to change it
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
                    <b>{it.name}</b>
                    {editing === it.id ? (
                      <form
                        className="price-edit"
                        onSubmit={(e) => {
                          e.preventDefault()
                          savePrice(it)
                        }}
                      >
                        <span>KSh</span>
                        <input autoFocus inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => savePrice(it)} aria-label={`Price of ${it.name}`} />
                        <span>/ {it.unit}</span>
                      </form>
                    ) : (
                      <button
                        className="price-btn"
                        onClick={() => {
                          setDraft(String(it.price))
                          setEditing(it.id)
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
      {shown.length === 0 && <Empty icon="box" title="No items match" />}

      <AddItemSheet open={addOpen} onClose={() => setAddOpen(false)} shop={shop} sections={[...new Set(items.map((i) => i.section))]} />
    </div>
  )
}

function AddItemSheet({ open, onClose, shop, sections }: { open: boolean; onClose: () => void; shop: Shop; sections: string[] }) {
  const store = useStore()
  const toast = useToast()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [unit, setUnit] = useState('piece')
  const [section, setSection] = useState(sections[0] ?? 'Other')
  const [emoji, setEmoji] = useState(CATEGORIES[shop.category].emoji)
  const ok = name.trim().length > 1 && Number(price) > 0 && unit.trim()

  return (
    <Sheet open={open} onClose={onClose} title="Add an item">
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
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kales" />
        </label>
        <div className="two">
          <label className="field">
            <span>Price (KSh)</span>
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="50" />
          </label>
          <label className="field">
            <span>Per</span>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bunch, kg, piece" />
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
        <button
          className="btn btn-primary btn-block"
          disabled={!ok}
          onClick={() => {
            store.addItem({ shopId: shop.id, name: name.trim(), price: Number(price), unit: unit.trim(), section, emoji })
            toast(`${name.trim()} added`)
            setName('')
            setPrice('')
            onClose()
          }}
        >
          Add item
        </button>
      </div>
    </Sheet>
  )
}

// ---------------- Riders ----------------

function RidersTab({ shop }: { shop: Shop }) {
  const store = useStore()
  const toast = useToast()
  const riders = store.riders.filter((r) => r.shopId === shop.id)
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [plate, setPlate] = useState('')
  const [removeId, setRemoveId] = useState<string | null>(null)

  const today = (t: number) => new Date(t).toDateString() === new Date().toDateString()
  const tripsToday = (id: string) => store.orders.filter((o) => o.riderId === id && o.status === 'delivered' && today(o.updatedAt)).length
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
              <small>{tripsToday(r.id)} deliveries today</small>
            </div>
            <CallLink phone={r.phone} label={`Call ${r.name}`} variant="round" />
            <button className="round-btn" onClick={() => setRemoveId(r.id)} aria-label={`Remove ${r.name}`}>
              <Icon name="trash" size={18} />
            </button>
          </div>
        ))}
        {riders.length === 0 && <Empty icon="bike" title="No riders yet" text="Add the boda guy you trust. He'll get your orders on his phone." />}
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
          <p className="hint-text">In the real app, the rider gets an SMS invite to join {shop.name}.</p>
          <button
            className="btn btn-primary btn-block"
            disabled={!okNew}
            onClick={() => {
              store.addRider({ shopId: shop.id, name: name.trim(), phone: phone.replace(/\s/g, ''), plate: plate.trim() })
              toast(`${name.trim()} added to your riders`, 'bike')
              setName('')
              setPhone('')
              setPlate('')
              setAddOpen(false)
            }}
          >
            Add rider
          </button>
        </div>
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
              if (removing) {
                store.removeRider(removing.id)
                toast(`${removing.name} removed`, 'trash')
              }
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
