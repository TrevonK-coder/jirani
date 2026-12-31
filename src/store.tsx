import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { seedItems, seedRiders, seedShops } from './data/seed'
import { POOL, freeShopRiders, rankPool } from './dispatch'
import type { Ranked } from './dispatch'
import { estatePoint, fetchDistances, haversineKm } from './geo'
import type { LatLng } from './geo'
import { PAYBILL, deferred, entry, owedBy, post, receivable } from './ledger'
import type { LedgerTx } from './ledger'
import { MARKET, commissionMinor, toMinor } from './market'
import type { ShopPlan } from './market'
import { DAILY_PASS, dayKey, settlePasses } from './pricing'
import type { CustomerProfile, DayPass, Item, ItemEdit, NewShop, Order, OrderLine, OrderStatus, PaymentMethod, Rider, Shop, ShopDetails } from './types'

// What every screen talks to (the Store interface), and the DEMO version of it: made-up shops,
// riders and orders that live only in this phone's localStorage. The demo never reads or writes
// the database. The real version, with real shops and orders, is src/realStore.tsx.

export interface Basket {
  shopId: string | null
  qty: Record<string, number> // itemId -> qty
}

export interface State {
  shops: Shop[]
  items: Item[]
  riders: Rider[]
  orders: Order[]
  passes: DayPass[]
  ledger: LedgerTx[] // Jirani's books: passes, refunds and pay-per-sale fees (see src/ledger.ts)
  basket: Basket
  profile: CustomerProfile
}

export interface NewOrder {
  customer: CustomerProfile
  note?: string
  pin?: { lat: number; lng: number }
  tip: number
  payment: PaymentMethod
  idempotencyKey: string // made once per checkout screen; a second tap returns the same order
}

/** The signed-in person (real side only). */
export interface LiveUser {
  id: string
  phone: string // 07… format; empty when signed in with email
  email?: string
}

export interface Store extends State {
  /** 'demo': made-up data on this phone. 'real': real shops and orders from the database. */
  mode: 'demo' | 'real'
  /** Real side: is the list of shops here yet? The demo is always 'ready'. */
  status: 'loading' | 'ready' | 'offline'
  /** Real side: true once we know who is signed in and which shops and riders are theirs. */
  accountReady: boolean
  /** Real side: the last try to reach the database failed. */
  offline: boolean
  retry: () => void
  user: LiveUser | null
  /** Shops this person may run, and rider places they hold. In the demo: all of them. */
  myShops: Shop[]
  myRiders: Rider[]
  /** Orders this person placed as a customer. `orders` also has those of their shop. */
  myOrders: Order[]
  /** Last error from the database (shown as a toast), cleared with clearNotice. */
  notice: string | null
  clearNotice: () => void
  signOut: () => Promise<void>
  /** Real checkout: the database prices and saves the order. */
  placeLiveOrder: (o: NewOrder) => Promise<Order>
  /** Opens a new shop for this person (closed until they switch it on). Returns its id. */
  openShop: (s: NewShop) => Promise<string>
  updateShop: (shopId: string, d: ShopDetails) => Promise<void>
  /** Real riders: a one-time code to join with their own account. Null in the demo. */
  riderCode: (riderId: string) => Promise<string | null>
  joinShop: (code: string) => Promise<void>
  /** Where deliveries go: the customer's map pin, or their estate centre. */
  here: LatLng
  // customer
  setQty: (shopId: string, itemId: string, qty: number) => void
  clearBasket: () => void
  basketLines: () => OrderLine[]
  saveProfile: (p: Partial<CustomerProfile>) => void
  placeOrder: (o: NewOrder) => Order | null
  // shop
  /** Moving an order: true only once it is really saved, so screens never say "done" too early. */
  setStatus: (orderId: string, status: OrderStatus) => Promise<boolean>
  assignRider: (orderId: string, riderId: string) => Promise<boolean>
  /** A small shop brings the order itself: no rider. */
  deliverMyself: (orderId: string) => Promise<boolean>
  /** No shop rider free: give the order to the best-ranked Jirani pool rider. */
  assignPool: (orderId: string) => Ranked | null
  /** Customer: the code from their M-Pesa message. */
  sendCode: (orderId: string, code: string) => Promise<boolean>
  /** Shop: the money is on the till (this also accepts the order), or it is not. */
  tillPayment: (orderId: string, arrived: boolean) => Promise<boolean>
  /** Shop, after a cancel: it sent the money back, or the money never came. */
  tillRefund: (orderId: string, sent: boolean) => Promise<boolean>
  /** Only the owner may change the till, not the shop's staff. */
  ownsShop: (shopId: string) => boolean
  /** An empty till puts the shop back on cash. Orders already placed keep the till they had. */
  setTill: (shopId: string, till: string) => Promise<void>
  toggleItem: (itemId: string) => void
  setPrice: (itemId: string, price: number) => Promise<boolean>
  updateItem: (itemId: string, d: ItemEdit) => Promise<void>
  removeItem: (itemId: string) => Promise<boolean>
  addItem: (item: Omit<Item, 'id' | 'inStock'>) => Promise<void>
  /** Returns false when the shop may not open or the change was refused. */
  toggleShopOpen: (shopId: string) => Promise<boolean>
  hasPass: (shopId: string) => boolean
  /** Pay-per-sale shops can always open; daily-pass shops need today's pass. */
  canOpen: (shopId: string) => boolean
  buyPass: (shopId: string) => DayPass
  setPlan: (shopId: string, plan: ShopPlan) => void
  /** Pay-per-sale fees not yet paid, in cents. */
  feesOwed: (shopId: string) => number
  payFees: (shopId: string) => string | null
  /** Returns the rider's one-time join code (null in the demo). */
  addRider: (r: Omit<Rider, 'id' | 'online'>) => Promise<string | null>
  removeRider: (riderId: string) => Promise<void>
  // rider
  toggleRiderOnline: (riderId: string) => Promise<boolean>
  // demo
  resetDemo: () => void
}

const KEY = 'jirani-demo-v6' // v6: customers pay the shop's till; the made-up tills can't be paid by anyone
export const emptyProfile: CustomerProfile = { name: '', phone: '', estate: 'Elgon View', landmark: '' }
const ref = () => 'S' + Math.random().toString(36).slice(2, 10).toUpperCase()
const DAY = 86400000
/** A made-up M-Pesa code for the demo. */
export const demoCode = () => 'DEMO' + Math.floor(100000 + Math.random() * 900000)

/** Ledger entries for a pass: paid, then earned (shop sold) or refunded (no sale). */
function passEntries(p: DayPass): LedgerTx[] {
  const amount = toMinor(p.price)
  const out = [entry('pass_paid', p.shopId, p.id, PAYBILL, deferred(p.shopId), amount, { at: p.paidAt })]
  if (p.status === 'used') out.push(entry('pass_earned', p.shopId, p.id, deferred(p.shopId), 'revenue:pass', amount, { at: p.paidAt + DAY }))
  if (p.status === 'refunded') out.push(entry('pass_refunded', p.shopId, p.id, deferred(p.shopId), PAYBILL, amount, { at: p.paidAt + DAY }))
  return out
}

// Demo: open shops already bought today's pass; Mama Wanjiku has a short history.
function seedPasses(): DayPass[] {
  const now = Date.now()
  const out: DayPass[] = seedShops
    .filter((s) => s.isOpen && s.plan === 'pass')
    .map((s) => ({ id: `pass-${s.id}-0`, shopId: s.id, date: dayKey(), price: DAILY_PASS[s.category], paidAt: now - 3 * 3600000, mpesaRef: ref(), status: 'active' }))
  const w = seedShops[0]
  out.push(
    { id: 'pass-w-1', shopId: w.id, date: dayKey(now - DAY), price: DAILY_PASS[w.category], paidAt: now - DAY, mpesaRef: ref(), status: 'used' },
    { id: 'pass-w-2', shopId: w.id, date: dayKey(now - 2 * DAY), price: DAILY_PASS[w.category], paidAt: now - 2 * DAY, mpesaRef: ref(), status: 'refunded' },
    { id: 'pass-w-3', shopId: w.id, date: dayKey(now - 3 * DAY), price: DAILY_PASS[w.category], paidAt: now - 3 * DAY, mpesaRef: ref(), status: 'used' },
  )
  return out
}

const fresh = (): State => {
  const passes = seedPasses()
  return {
    shops: seedShops,
    items: seedItems,
    riders: seedRiders,
    orders: [],
    passes,
    ledger: post([], passes.flatMap(passEntries)),
    basket: { shopId: null, qty: {} },
    profile: emptyProfile,
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = { ...fresh(), ...(JSON.parse(raw) as Partial<State>) }
      // New day: settle yesterday's passes (earned or refunded, in the ledger too)
      // and close daily-pass shops that haven't paid today.
      const passes = settlePasses(s.passes, s.orders)
      const ledger = post(s.ledger, passes.flatMap(passEntries))
      const today = dayKey()
      const paid = new Set(passes.filter((p) => p.date === today).map((p) => p.shopId))
      return {
        ...s,
        passes,
        ledger,
        shops: s.shops.map((sh) => (sh.isOpen && sh.plan === 'pass' && !paid.has(sh.id) ? { ...sh, isOpen: false } : sh)),
      }
    }
  } catch {
    /* corrupted or blocked storage: start over */
  }
  return fresh()
}

export const Ctx = createContext<Store | null>(null)

/** Road distance and boda time from every shop to the customer's pin (one OSRM request). */
export function useDistances(list: Omit<Shop, 'distanceKm' | 'rideMins'>[], here: LatLng): Shop[] {
  const points = list.map((s) => `${s.id}@${s.lat},${s.lng}`).join('|')
  const listRef = useRef(list)
  listRef.current = list
  const [roads, setRoads] = useState<Record<string, { km: number; mins: number }>>({})
  useEffect(() => {
    let live = true
    const now = listRef.current
    fetchDistances(here, now).then((d) => {
      if (live) setRoads(Object.fromEntries(now.map((s, i) => [s.id, d[i]])))
    })
    return () => {
      live = false
    }
  }, [here, points])
  return useMemo(
    () =>
      list.map((s) => {
        const road = roads[s.id]
        const km = road?.km ?? haversineKm(here, s) * 1.35
        return { ...s, distanceKm: Math.round(km * 10) / 10, rideMins: road?.mins ?? Math.max(2, Math.round(km * 3)) }
      }),
    [list, roads, here],
  )
}

export function DemoStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [state])

  // Keep several open tabs in sync (handy for demoing customer + shop + rider side by side).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue) as State)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const here = useMemo<LatLng>(
    () => state.profile.pin ?? estatePoint(state.profile.estate),
    [state.profile.pin, state.profile.estate],
  )
  const shops = useDistances(state.shops, here)

  const patchOrder = useCallback((orderId: string, patch: Partial<Order>) => {
    setState((s) => {
      const o = s.orders.find((x) => x.id === orderId)
      if (!o) return s
      const now = Date.now()
      const next: Order = { ...o, ...patch, updatedAt: now }
      if (patch.status && patch.status !== o.status) {
        next.times = { ...o.times, [patch.status]: now }
        // Cash is paid when the rider hands over the order.
        if (patch.status === 'delivered' && o.paymentStatus === 'cash_due') next.paymentStatus = 'paid'
        // Cancelled after paying the till (or saying so): the shop has to send the money back.
        if (patch.status === 'cancelled' && o.payment === 'mpesa_till') {
          if (o.paymentStatus === 'paid' || (o.paymentStatus === 'pending' && o.mpesaCode)) next.refund = 'due'
          else next.paymentStatus = 'failed'
        }
      }
      // Pay-per-sale shops owe a fee once the order is delivered (once per order: the id is the order code).
      const fee = commissionMinor(subtotal(o.lines))
      const ledger =
        patch.status === 'delivered' && o.plan === 'commission' && fee > 0
          ? post(s.ledger, [entry('commission', o.shopId, o.id, receivable(o.shopId), 'revenue:commission', fee, { orderId: o.id, at: now })])
          : s.ledger
      return { ...s, ledger, orders: s.orders.map((x) => (x.id === orderId ? next : x)) }
    })
  }, [])

  const mapItems = (fn: (it: Item) => Item) => setState((s) => ({ ...s, items: s.items.map(fn) }))

  const store = useMemo<Store>(() => {
    const basketLines = (): OrderLine[] => {
      const { basket, items } = stateRef.current
      return items
        .filter((i) => basket.qty[i.id])
        .map((i) => ({ itemId: i.id, name: i.name, unit: i.unit, emoji: i.emoji, price: i.price, qty: basket.qty[i.id] }))
    }

    return {
      ...state,
      mode: 'demo',
      status: 'ready',
      accountReady: true,
      offline: false,
      retry: () => {},
      user: null,
      myShops: shops,
      myRiders: state.riders,
      myOrders: state.orders,
      notice: null,
      clearNotice: () => {},
      signOut: async () => {},
      placeLiveOrder: async () => {
        throw new Error('The demo never places real orders')
      },
      openShop: async (n) => {
        const id = `shop-demo-${Date.now().toString(36)}`
        const shop: Shop = {
          id,
          name: n.name,
          owner: n.owner,
          category: n.category,
          tagline: '',
          estate: n.estate,
          lat: n.pin.lat,
          lng: n.pin.lng,
          phone: n.phone,
          deliveryFee: 50,
          minOrder: 0,
          prepMins: 10,
          distanceKm: 0,
          hours: '7am – 8pm',
          isOpen: false,
          plan: 'commission',
        }
        setState((s) => ({ ...s, shops: [...s.shops, shop] }))
        return id
      },
      updateShop: async (shopId, d) => setState((s) => ({ ...s, shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, ...d, lat: d.pin.lat, lng: d.pin.lng } : sh)) })),
      riderCode: async () => null,
      joinShop: async () => {},
      shops,
      here,
      basketLines,

      setQty: (shopId, itemId, qty) =>
        setState((s) => {
          // One basket = one shop = one rider trip.
          const base = s.basket.shopId === shopId ? s.basket.qty : {}
          const next = { ...base, [itemId]: Math.max(0, qty) }
          if (next[itemId] === 0) delete next[itemId]
          return { ...s, basket: { shopId: Object.keys(next).length ? shopId : null, qty: next } }
        }),
      clearBasket: () => setState((s) => ({ ...s, basket: { shopId: null, qty: {} } })),
      saveProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),

      placeOrder: (o) => {
        const s = stateRef.current
        // Same checkout submitted twice (double tap, slow network): return the first order.
        const again = s.orders.find((x) => x.idempotencyKey === o.idempotencyKey)
        if (again) return again
        const shop = s.shops.find((x) => x.id === s.basket.shopId)
        const lines = basketLines()
        if (!shop || lines.length === 0) return null
        const now = Date.now()
        const created: Order = {
          id: `JR-${String(now).slice(-5)}`,
          shopId: shop.id,
          customerName: o.customer.name,
          customerPhone: o.customer.phone,
          estate: o.customer.estate,
          landmark: o.customer.landmark,
          note: o.note?.trim() || undefined,
          pin: o.pin ?? o.customer.pin ?? estatePoint(o.customer.estate),
          place: o.customer.place,
          lines,
          deliveryFee: shop.deliveryFee,
          tip: o.tip,
          payment: o.payment,
          paymentStatus: o.payment === 'cash' ? 'cash_due' : 'pending',
          till: o.payment === 'cash' ? undefined : shop.mpesaTill,
          idempotencyKey: o.idempotencyKey,
          plan: shop.plan,
          status: 'placed',
          times: { placed: now },
          createdAt: now,
          updatedAt: now,
        }
        // Checked again inside the update: two taps in the same instant both get past the check above.
        setState((st) =>
          st.orders.some((x) => x.idempotencyKey === o.idempotencyKey)
            ? st
            : { ...st, profile: o.customer, orders: [created, ...st.orders], basket: { shopId: null, qty: {} } },
        )
        return created
      },

      setStatus: async (id, status) => {
        patchOrder(id, { status })
        return true
      },
      assignRider: async (id, riderId) => {
        const r = stateRef.current.riders.find((x) => x.id === riderId)
        patchOrder(id, { riderId, status: 'assigned', dispatch: r?.shopId === POOL ? 'pool' : 'shop' })
        return true
      },
      deliverMyself: async (id) => {
        patchOrder(id, { riderId: undefined, status: 'assigned', dispatch: 'shop' })
        return true
      },
      assignPool: (id) => {
        const s = stateRef.current
        const o = s.orders.find((x) => x.id === id)
        const shop = s.shops.find((x) => x.id === o?.shopId)
        if (!o || !shop) return null
        const best = rankPool(shop, s.riders, s.orders)[0]
        if (best) patchOrder(id, { riderId: best.rider.id, status: 'assigned', dispatch: 'pool' })
        return best ?? null
      },
      sendCode: async (id, code) => {
        const o = stateRef.current.orders.find((x) => x.id === id)
        patchOrder(id, { mpesaCode: code, paymentStatus: 'pending', ...(o?.status === 'cancelled' ? { refund: 'due' as const } : {}) })
        return true
      },
      tillPayment: async (id, arrived) => {
        patchOrder(id, arrived ? { paymentStatus: 'paid', status: 'accepted' } : { paymentStatus: 'failed' })
        return true
      },
      tillRefund: async (id, sent) => {
        patchOrder(id, sent ? { refund: 'sent', paymentStatus: 'refunded' } : { refund: undefined, paymentStatus: 'failed' })
        return true
      },
      ownsShop: () => true,
      setTill: async (shopId, till) => setState((s) => ({ ...s, shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, mpesaTill: till || undefined } : sh)) })),
      toggleItem: (itemId) => mapItems((it) => (it.id === itemId ? { ...it, inStock: !it.inStock } : it)),
      setPrice: async (itemId, price) => {
        mapItems((it) => (it.id === itemId ? { ...it, price } : it))
        return true
      },
      updateItem: async (itemId, d) => mapItems((it) => (it.id === itemId ? { ...it, ...d } : it)),
      removeItem: async (itemId) => {
        setState((s) => ({ ...s, items: s.items.filter((i) => i.id !== itemId) }))
        return true
      },
      addItem: async (item) =>
        setState((s) => ({
          ...s,
          items: [...s.items, { ...item, id: `${item.shopId}-${Date.now().toString(36)}`, inStock: true }],
        })),
      hasPass: (shopId) => stateRef.current.passes.some((p) => p.shopId === shopId && p.date === dayKey()),
      canOpen: (shopId) => {
        const s = stateRef.current
        const shop = s.shops.find((x) => x.id === shopId)
        return shop?.plan === 'commission' || s.passes.some((p) => p.shopId === shopId && p.date === dayKey())
      },
      setPlan: (shopId, plan) =>
        setState((s) => {
          const paidToday = s.passes.some((p) => p.shopId === shopId && p.date === dayKey())
          return {
            ...s,
            // Moving to the daily pass without today's pass closes the shop until it pays.
            shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, plan, isOpen: plan === 'pass' && !paidToday ? false : sh.isOpen } : sh)),
          }
        }),
      feesOwed: (shopId) => owedBy(stateRef.current.ledger, shopId),
      payFees: (shopId) => {
        const owed = owedBy(stateRef.current.ledger, shopId)
        if (owed <= 0) return null
        const receipt = ref()
        setState((s) => ({ ...s, ledger: post(s.ledger, [entry('commission_paid', shopId, receipt, PAYBILL, receivable(shopId), owedBy(s.ledger, shopId))]) }))
        return receipt
      },
      buyPass: (shopId) => {
        const shop = stateRef.current.shops.find((x) => x.id === shopId)!
        const pass: DayPass = {
          id: `pass-${shopId}-${Date.now().toString(36)}`,
          shopId,
          date: dayKey(),
          price: DAILY_PASS[shop.category],
          paidAt: Date.now(),
          mpesaRef: ref(),
          status: 'active',
        }
        setState((s) => ({
          ...s,
          passes: [pass, ...s.passes],
          ledger: post(s.ledger, passEntries(pass)),
          shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: true } : sh)),
        }))
        return pass
      },
      toggleShopOpen: async (shopId) => {
        const s = stateRef.current
        const shop = s.shops.find((x) => x.id === shopId)
        const allowed = shop?.plan === 'commission' || s.passes.some((p) => p.shopId === shopId && p.date === dayKey())
        if (!shop || (!shop.isOpen && !allowed)) return false // a daily-pass shop opens only with today's pass
        setState((st) => ({ ...st, shops: st.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: !shop.isOpen } : sh)) }))
        return true
      },
      addRider: async (r) => {
        setState((s) => ({ ...s, riders: [...s.riders, { ...r, id: `rider-${Date.now().toString(36)}`, online: false }] }))
        return null
      },
      removeRider: async (riderId) => setState((s) => ({ ...s, riders: s.riders.filter((r) => r.id !== riderId) })),
      toggleRiderOnline: async (riderId) => {
        setState((s) => ({ ...s, riders: s.riders.map((r) => (r.id === riderId ? { ...r, online: !r.online } : r)) }))
        return true
      },
      resetDemo: () => setState(fresh()),
    }
  }, [state, shops, here, patchOrder])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside a store provider')
  return s
}

// ---------- helpers ----------

export const subtotal = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + l.price * l.qty, 0)
export const orderTotal = (o: Pick<Order, 'lines' | 'deliveryFee' | 'tip'>) => subtotal(o.lines) + o.deliveryFee + (o.tip || 0)
export const itemCount = (lines: OrderLine[]) => lines.reduce((n, l) => n + l.qty, 0)

/** '1 item', '3 items' */
export const itemsLabel = (lines: OrderLine[]) => `${itemCount(lines)} ${itemCount(lines) === 1 ? 'item' : 'items'}`

export const ksh = (n: number) => `KSh ${n.toLocaleString(MARKET.locale)}`
/** Format an amount stored in cents. */
export const kshMinor = (minor: number) => ksh(minor / MARKET.minorUnits)

/** Delivery window in minutes: packing time + boda ride along the real road route. */
export const etaRange = (shop: Pick<Shop, 'prepMins' | 'distanceKm' | 'rideMins'>) => {
  const base = shop.prepMins + (shop.rideMins ?? Math.round(shop.distanceKm * 3))
  return [base, base + 10] as const
}
export const etaLabel = (shop: Pick<Shop, 'prepMins' | 'distanceKm' | 'rideMins'>) => {
  const [a, b] = etaRange(shop)
  return `${a}–${b} min`
}

export const statusLabel: Record<OrderStatus, string> = {
  placed: 'Waiting for the shop',
  accepted: 'Packing your order',
  assigned: 'Rider heading to the shop',
  picked_up: 'On the way to you',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

/** Where the order is, in the customer's words. Before the shop starts, paying the till comes first. */
export const orderStatus = (o: Order) =>
  o.status === 'placed' && o.payment === 'mpesa_till'
    ? o.paymentStatus === 'failed'
      ? 'Payment not found yet'
      : o.mpesaCode
        ? 'Shop is checking your payment'
        : 'Pay the shop to start'
    : statusLabel[o.status]

export const isActive = (o: Order) => o.status !== 'delivered' && o.status !== 'cancelled'

export const clock = (t?: number) =>
  t ? new Date(t).toLocaleTimeString('en-KE', { hour: 'numeric', minute: '2-digit' }) : ''

export const timeAgo = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(t).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })
}

export const validPhone = (p: string) => MARKET.phone.test(p.replace(/\s/g, ''))

/** The money, in the shop's words. */
export const paymentLabel = (o: Order) => {
  if (o.refund === 'due') return o.paymentStatus === 'paid' ? 'Send money back' : 'Check the money'
  if (o.paymentStatus === 'pending') return o.mpesaCode ? 'Check the money' : 'Not paid yet'
  return { paid: 'Paid', failed: o.mpesaCode ? 'No money came' : 'Not paid', cash_due: 'Cash on delivery', refunded: 'Sent back' }[o.paymentStatus]
}

export { freeShopRiders, rankPool }
