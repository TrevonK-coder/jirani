import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { seedItems, seedRiders, seedShops } from './data/seed'
import { estatePoint, fetchDistances, haversineKm } from './geo'
import type { LatLng } from './geo'
import { DAILY_PASS, dayKey, settlePasses } from './pricing'
import type { CustomerProfile, DayPass, Item, Order, OrderLine, OrderStatus, PaymentMethod, Rider, Shop } from './types'

// Demo store: everything lives in localStorage on this phone.
// This is the one file to replace with a real backend (e.g. Supabase) later.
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
  basket: Basket
  profile: CustomerProfile
}

export interface NewOrder {
  customer: CustomerProfile
  note?: string
  pin?: { lat: number; lng: number }
  tip: number
  payment: PaymentMethod
}

interface Store extends State {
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
  toggleItem: (itemId: string) => void
  setPrice: (itemId: string, price: number) => void
  addItem: (item: Omit<Item, 'id' | 'inStock'>) => void
  toggleShopOpen: (shopId: string) => void
  hasPass: (shopId: string) => boolean
  buyPass: (shopId: string) => DayPass
  addRider: (r: Omit<Rider, 'id' | 'online'>) => void
  removeRider: (riderId: string) => void
  // rider
  toggleRiderOnline: (riderId: string) => void
  // demo
  resetDemo: () => void
}

const KEY = 'jirani-demo-v3' // v3: shops and orders carry real map positions
const emptyProfile: CustomerProfile = { name: '', phone: '', estate: 'Elgon View', landmark: '' }
const ref = () => 'S' + Math.random().toString(36).slice(2, 10).toUpperCase()
const DAY = 86400000

// Demo: open shops already bought today's pass; Mama Wanjiku has a short history.
function seedPasses(): DayPass[] {
  const now = Date.now()
  const out: DayPass[] = seedShops
    .filter((s) => s.isOpen)
    .map((s) => ({ id: `pass-${s.id}-0`, shopId: s.id, date: dayKey(), price: DAILY_PASS[s.category], paidAt: now - 3 * 3600000, mpesaRef: ref(), status: 'active' }))
  const w = seedShops[0]
  out.push(
    { id: 'pass-w-1', shopId: w.id, date: dayKey(now - DAY), price: DAILY_PASS[w.category], paidAt: now - DAY, mpesaRef: ref(), status: 'used' },
    { id: 'pass-w-2', shopId: w.id, date: dayKey(now - 2 * DAY), price: DAILY_PASS[w.category], paidAt: now - 2 * DAY, mpesaRef: ref(), status: 'refunded' },
    { id: 'pass-w-3', shopId: w.id, date: dayKey(now - 3 * DAY), price: DAILY_PASS[w.category], paidAt: now - 3 * DAY, mpesaRef: ref(), status: 'used' },
  )
  return out
}

const fresh = (): State => ({
  shops: seedShops,
  items: seedItems,
  riders: seedRiders,
  orders: [],
  passes: seedPasses(),
  basket: { shopId: null, qty: {} },
  profile: emptyProfile,
})

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = { ...fresh(), ...(JSON.parse(raw) as Partial<State>) }
      // New day: settle yesterday's passes and close shops that haven't paid today.
      const passes = settlePasses(s.passes, s.orders)
      const today = dayKey()
      const paid = new Set(passes.filter((p) => p.date === today).map((p) => p.shopId))
      return { ...s, passes, shops: s.shops.map((sh) => (sh.isOpen && !paid.has(sh.id) ? { ...sh, isOpen: false } : sh)) }
    }
  } catch {
    /* corrupted or blocked storage: start over */
  }
  return fresh()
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
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => {
        if (o.id !== orderId) return o
        const now = Date.now()
        const times = patch.status ? { ...o.times, [patch.status]: now } : o.times
        return { ...o, ...patch, times, updatedAt: now }
      }),
    }))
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
          status: 'placed',
          times: { placed: now },
          createdAt: now,
          updatedAt: now,
        }
        setState((st) => ({ ...st, profile: o.customer, orders: [created, ...st.orders], basket: { shopId: null, qty: {} } }))
        return created
      },

      setStatus: (id, status) => patchOrder(id, { status }),
      assignRider: (id, riderId) => patchOrder(id, { riderId, status: 'assigned' }),
      toggleItem: (itemId) => mapItems((it) => (it.id === itemId ? { ...it, inStock: !it.inStock } : it)),
      setPrice: (itemId, price) => mapItems((it) => (it.id === itemId ? { ...it, price } : it)),
      addItem: (item) =>
        setState((s) => ({
          ...s,
          items: [...s.items, { ...item, id: `${item.shopId}-${Date.now().toString(36)}`, inStock: true }],
        })),
      hasPass: (shopId) => stateRef.current.passes.some((p) => p.shopId === shopId && p.date === dayKey()),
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
          shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: true } : sh)),
        }))
        return pass
      },
      toggleShopOpen: (shopId) =>
        setState((s) => ({ ...s, shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: !sh.isOpen } : sh)) })),
      addRider: (r) =>
        setState((s) => ({ ...s, riders: [...s.riders, { ...r, id: `rider-${Date.now().toString(36)}`, online: false }] })),
      removeRider: (riderId) => setState((s) => ({ ...s, riders: s.riders.filter((r) => r.id !== riderId) })),
      toggleRiderOnline: (riderId) =>
        setState((s) => ({ ...s, riders: s.riders.map((r) => (r.id === riderId ? { ...r, online: !r.online } : r)) })),
      resetDemo: () => setState(fresh()),
    }
  }, [state, shops, here, patchOrder])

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

export const ksh = (n: number) => `KSh ${n.toLocaleString('en-KE')}`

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

export const validPhone = (p: string) => /^(?:\+?254|0)[17]\d{8}$/.test(p.replace(/\s/g, ''))
