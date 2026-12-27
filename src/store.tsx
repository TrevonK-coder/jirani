import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { seedItems, seedRiders, seedShops } from './data/seed'
import { POOL, freeShopRiders, rankPool } from './dispatch'
import type { Ranked } from './dispatch'
import { estatePoint, fetchDistances, haversineKm } from './geo'
import type { LatLng } from './geo'
import { PAYBILL, deferred, entry, owedBy, post, receivable } from './ledger'
import type { LedgerTx } from './ledger'
import * as live from './lib/live'
import { fetchCatalogue, supabase } from './lib/supabase'
import type { Catalogue } from './lib/supabase'
import { MARKET, commissionMinor, toMinor } from './market'
import type { ShopPlan } from './market'
import { DAILY_PASS, dayKey, settlePasses } from './pricing'
import type { CustomerProfile, DayPass, Item, Order, OrderLine, OrderStatus, PaymentMethod, Rider, Shop } from './types'

// Demo store: orders, passes and the ledger still live in localStorage on this phone.
// The shop catalogue (shops, items, prices) is read from Supabase when online; see mergeCatalogue.
// Screens only talk to the functions exposed here.

export interface Basket {
  shopId: string | null
  qty: Record<string, number> // itemId -> qty
}

interface State {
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

/** Signed in with a phone number: orders are real and live in the database. */
export interface LiveUser {
  id: string
  phone: string // 07… format; empty when signed in with email
  email?: string
}

interface Store extends State {
  /** Set when signed in. Then `orders` are the real orders from the database, not the demo ones. */
  user: LiveUser | null
  /** Last error from the database (shown as a toast), cleared with clearNotice. */
  notice: string | null
  clearNotice: () => void
  signOut: () => Promise<void>
  /** Signed-in checkout: the database prices and saves the order. */
  placeLiveOrder: (o: NewOrder) => Promise<Order>
  /** Where deliveries go: the customer's map pin, or their estate centre. */
  here: LatLng
  // customer
  setQty: (shopId: string, itemId: string, qty: number) => void
  clearBasket: () => void
  basketLines: () => OrderLine[]
  saveProfile: (p: Partial<CustomerProfile>) => void
  placeOrder: (o: NewOrder) => Order | null
  // shop
  setStatus: (orderId: string, status: OrderStatus) => void
  assignRider: (orderId: string, riderId: string) => void
  /** No shop rider free: give the order to the best-ranked Jirani pool rider. */
  assignPool: (orderId: string) => Ranked | null
  /** M-Pesa confirmation for an order. Safe to call more than once with the same receipt. */
  confirmPayment: (orderId: string, receipt: string) => void
  toggleItem: (itemId: string) => void
  setPrice: (itemId: string, price: number) => void
  addItem: (item: Omit<Item, 'id' | 'inStock'>) => void
  toggleShopOpen: (shopId: string) => void
  hasPass: (shopId: string) => boolean
  /** Pay-per-sale shops can always open; daily-pass shops need today's pass. */
  canOpen: (shopId: string) => boolean
  buyPass: (shopId: string) => DayPass
  setPlan: (shopId: string, plan: ShopPlan) => void
  /** Pay-per-sale fees not yet paid, in cents. */
  feesOwed: (shopId: string) => number
  payFees: (shopId: string) => string | null
  addRider: (r: Omit<Rider, 'id' | 'online'>) => void
  removeRider: (riderId: string) => void
  // rider
  toggleRiderOnline: (riderId: string) => void
  // demo
  resetDemo: () => void
}

const KEY = 'jirani-demo-v4' // v4: shop plans, payment status, ledger, rider pool
const emptyProfile: CustomerProfile = { name: '', phone: '', estate: 'Elgon View', landmark: '' }
const ref = () => 'S' + Math.random().toString(36).slice(2, 10).toUpperCase()
const DAY = 86400000
/** Demo M-Pesa receipt, the same for the same order in every open tab. */
const receiptFor = (orderId: string) => 'SK' + [...orderId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase().padStart(8, '0').slice(-8)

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

/**
 * Fold the live catalogue from Supabase into the demo state. Names, prices, photos and shop
 * details come from the database; open/closed, plan and stock stay as set on this phone
 * (the demo shop screens change them locally). Shops or items only in the database are added.
 */
function mergeCatalogue(s: State, c: Catalogue): State {
  // The database is the list of record: a shop or item deleted there disappears here too.
  // What stays local is demo-only state (open/closed, plan, stock) until those move to the database.
  const shopById = new Map(s.shops.map((sh) => [sh.id, sh]))
  const itemById = new Map(s.items.map((it) => [it.id, it]))
  const shops = c.shops.map((db) => {
    const mine = shopById.get(db.id)
    return mine ? { ...mine, ...db, isOpen: mine.isOpen, plan: mine.plan } : { ...db, distanceKm: 0 }
  })
  const liveShops = new Set(shops.map((sh) => sh.id))
  const items = c.items.map((db) => {
    const mine = itemById.get(db.id)
    return mine ? { ...mine, ...db, inStock: mine.inStock } : db
  })
  const basketGone = s.basket.shopId !== null && !liveShops.has(s.basket.shopId)
  return {
    ...s,
    shops,
    items,
    riders: s.riders.filter((r) => r.shopId === POOL || liveShops.has(r.shopId)),
    basket: basketGone ? { shopId: null, qty: {} } : s.basket,
  }
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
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

  // Live catalogue from the database; the seeded demo data stays if the phone is offline.
  useEffect(() => {
    let live = true
    fetchCatalogue()
      .then((c) => {
        if (live && c) setState((s) => mergeCatalogue(s, c))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  // ---------- Signed-in mode: real orders from the database ----------
  const [user, setUser] = useState<LiveUser | null>(null)
  const [liveOrders, setLiveOrders] = useState<Order[]>([])
  const [riderIds, setRiderIds] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const clearNotice = useCallback(() => setNotice(null), [])
  useEffect(() => {
    const apply = (s: { user: { id: string; phone?: string; email?: string } } | null) =>
      setUser((u) => (s ? (u?.id === s.user.id ? u : { id: s.user.id, phone: live.toLocal(s.user.phone), email: s.user.email || undefined }) : null))
    supabase.auth.getSession().then(({ data }) => apply(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => apply(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const refreshLive = useCallback(async () => {
    try {
      const [orders, ids] = await Promise.all([live.fetchOrders(), live.fetchRiderIds()])
      setLiveOrders(orders)
      setRiderIds(ids)
    } catch (e) {
      setNotice((e as Error).message)
    }
  }, [])
  useEffect(() => {
    if (!user) {
      setLiveOrders([])
      return
    }
    void refreshLive()
    let t: ReturnType<typeof setTimeout> | undefined
    const stop = live.watchOrders(() => {
      clearTimeout(t)
      t = setTimeout(() => void refreshLive(), 300) // one refetch for a burst of changes
    })
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [user, refreshLive])
  const liveRef = useRef({ liveOrders, riderIds })
  liveRef.current = { liveOrders, riderIds }

  /** Real order: show the change at once, ask the database, and reload if it says no. */
  const liveStatus = useCallback(
    (o: Order, status: OrderStatus, riderSlug?: string) => {
      const now = Date.now()
      setLiveOrders((list) =>
        list.map((x) =>
          x.id === o.id ? { ...x, status, riderId: riderSlug ?? x.riderId, times: { ...x.times, [status]: now }, updatedAt: now } : x,
        ),
      )
      const riderDb = riderSlug ? liveRef.current.riderIds[riderSlug] : undefined
      if (riderSlug && !riderDb) {
        setNotice('That rider is not linked to the database yet')
        void refreshLive()
        return
      }
      live.setStatus(o.dbId!, status, riderDb).catch((e: Error) => {
        setNotice(e.message)
        void refreshLive()
      })
    },
    [refreshLive],
  )

  // Keep several open tabs in sync (handy for demoing customer + shop + rider side by side).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue) as State)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Road distance and boda time from every shop to the customer's pin (one OSRM request).
  const here = useMemo<LatLng>(
    () => state.profile.pin ?? estatePoint(state.profile.estate),
    [state.profile.pin, state.profile.estate],
  )
  const shopPoints = state.shops.map((s) => `${s.id}@${s.lat},${s.lng}`).join('|')
  const [roads, setRoads] = useState<Record<string, { km: number; mins: number }>>({})
  useEffect(() => {
    let live = true
    const shops = stateRef.current.shops
    fetchDistances(here, shops).then((d) => {
      if (live) setRoads(Object.fromEntries(shops.map((s, i) => [s.id, d[i]])))
    })
    return () => {
      live = false
    }
  }, [here, shopPoints])

  const shops = useMemo(
    () =>
      state.shops.map((s) => {
        const road = roads[s.id]
        const km = road?.km ?? haversineKm(here, s) * 1.35
        return { ...s, distanceKm: Math.round(km * 10) / 10, rideMins: road?.mins ?? Math.max(2, Math.round(km * 3)) }
      }),
    [state.shops, roads, here],
  )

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
        // Cancelled after an M-Pesa payment: the shop sends the money back.
        if (patch.status === 'cancelled' && o.paymentStatus === 'paid') next.paymentStatus = 'refunded'
        if (patch.status === 'cancelled' && o.paymentStatus === 'pending') next.paymentStatus = 'failed'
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

  const confirm = useCallback((orderId: string, receipt: string) => {
    setState((s) => {
      const o = s.orders.find((x) => x.id === orderId)
      if (!o || o.paymentStatus !== 'pending' || o.status === 'cancelled') return s // already confirmed, or nothing to confirm
      return { ...s, orders: s.orders.map((x) => (x.id === orderId ? { ...x, paymentStatus: 'paid', mpesaRef: receipt, updatedAt: Date.now() } : x)) }
    })
  }, [])

  // Demo M-Pesa: the confirmation (callback) arrives a few seconds after the
  // customer enters their PIN. Every open tab may "receive" it; confirmPayment
  // ignores repeats, the way the real server must ignore a callback sent twice.
  const hasPending = state.orders.some((o) => o.paymentStatus === 'pending' && o.status !== 'cancelled')
  useEffect(() => {
    if (!hasPending) return
    const t = setInterval(() => {
      const due = stateRef.current.orders.filter((o) => o.paymentStatus === 'pending' && o.status !== 'cancelled' && Date.now() - o.createdAt > 4000)
      for (const o of due) confirm(o.id, receiptFor(o.id))
    }, 1000)
    return () => clearInterval(t)
  }, [hasPending]) // eslint-disable-line react-hooks/exhaustive-deps


  const mapItems = (fn: (it: Item) => Item) => setState((s) => ({ ...s, items: s.items.map(fn) }))

  const store = useMemo<Store>(() => {
    const basketLines = (): OrderLine[] => {
      const { basket, items } = stateRef.current
      return items
        .filter((i) => basket.qty[i.id])
        .map((i) => ({ itemId: i.id, name: i.name, unit: i.unit, emoji: i.emoji, price: i.price, qty: basket.qty[i.id] }))
    }

    const liveOrder = (id: string) => (user ? liveRef.current.liveOrders.find((x) => x.id === id) : undefined)
    // Signed in: the screens see the real orders. Riders that only exist in the database are not
    // added here; the demo rider list is used for names and pool ranking.
    const orders = user ? liveOrders : state.orders

    return {
      ...state,
      orders,
      shops,
      here,
      basketLines,
      user,
      notice,
      clearNotice,
      signOut: async () => {
        await live.signOut()
        setUser(null)
      },
      placeLiveOrder: async (o) => {
        const s = stateRef.current
        const shop = s.shops.find((x) => x.id === s.basket.shopId)
        const lines = basketLines()
        if (!shop || lines.length === 0) throw new Error('Your basket is empty')
        const created = await live.placeOrder({
          shopSlug: shop.id,
          lines,
          payment: o.payment,
          idempotencyKey: o.idempotencyKey,
          name: o.customer.name,
          phone: o.customer.phone,
          estate: o.customer.estate,
          landmark: o.customer.landmark,
          pin: o.pin ?? o.customer.pin ?? estatePoint(o.customer.estate),
          place: o.customer.place,
          tip: o.tip,
          note: o.note,
        })
        void live.saveName(user!.id, o.customer.name)
        setLiveOrders((list) => [created, ...list.filter((x) => x.id !== created.id)])
        setState((st) => ({ ...st, profile: o.customer, basket: { shopId: null, qty: {} } }))
        return created
      },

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

      setStatus: (id, status) => {
        const lo = liveOrder(id)
        if (lo) liveStatus(lo, status)
        else patchOrder(id, { status })
      },
      assignRider: (id, riderId) => {
        const lo = liveOrder(id)
        if (lo) return liveStatus(lo, 'assigned', riderId)
        const r = stateRef.current.riders.find((x) => x.id === riderId)
        patchOrder(id, { riderId, status: 'assigned', dispatch: r?.shopId === POOL ? 'pool' : 'shop' })
      },
      assignPool: (id) => {
        const s = stateRef.current
        const lo = liveOrder(id)
        const o = lo ?? s.orders.find((x) => x.id === id)
        const shop = s.shops.find((x) => x.id === o?.shopId)
        if (!o || !shop) return null
        // Signed in: only pool riders the database lets this shop use (checked and working).
        const pool = lo ? s.riders.filter((r) => r.shopId !== POOL || liveRef.current.riderIds[r.id]) : s.riders
        const best = rankPool(shop, pool, lo ? liveRef.current.liveOrders : s.orders)[0]
        if (best && lo) liveStatus(lo, 'assigned', best.rider.id)
        else if (best) patchOrder(id, { riderId: best.rider.id, status: 'assigned', dispatch: 'pool' })
        return best ?? null
      },
      confirmPayment: confirm,
      toggleItem: (itemId) => mapItems((it) => (it.id === itemId ? { ...it, inStock: !it.inStock } : it)),
      setPrice: (itemId, price) => mapItems((it) => (it.id === itemId ? { ...it, price } : it)),
      addItem: (item) =>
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
      toggleShopOpen: (shopId) =>
        setState((s) => {
          const shop = s.shops.find((x) => x.id === shopId)
          const allowed = shop?.plan === 'commission' || s.passes.some((p) => p.shopId === shopId && p.date === dayKey())
          if (shop && !shop.isOpen && !allowed) return s // a daily-pass shop opens only with today's pass
          return { ...s, shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: !sh.isOpen } : sh)) }
        }),
      addRider: (r) =>
        setState((s) => ({ ...s, riders: [...s.riders, { ...r, id: `rider-${Date.now().toString(36)}`, online: false }] })),
      removeRider: (riderId) => setState((s) => ({ ...s, riders: s.riders.filter((r) => r.id !== riderId) })),
      toggleRiderOnline: (riderId) =>
        setState((s) => ({ ...s, riders: s.riders.map((r) => (r.id === riderId ? { ...r, online: !r.online } : r)) })),
      resetDemo: () => setState(fresh()),
    }
  }, [state, shops, here, patchOrder, confirm, user, liveOrders, notice, liveStatus])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}

// ---------- helpers ----------

export const subtotal = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + l.price * l.qty, 0)
export const orderTotal = (o: Pick<Order, 'lines' | 'deliveryFee' | 'tip'>) => subtotal(o.lines) + o.deliveryFee + (o.tip || 0)
export const itemCount = (lines: OrderLine[]) => lines.reduce((n, l) => n + l.qty, 0)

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

export const paymentLabel: Record<Order['paymentStatus'], string> = {
  pending: 'Waiting for M-Pesa',
  paid: 'Paid',
  failed: 'Not paid',
  cash_due: 'Cash on delivery',
  refunded: 'Refunded',
}

export { freeShopRiders, rankPool }
