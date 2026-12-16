import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { seedItems, seedRiders, seedShops } from './data/seed'
import type { Item, Order, OrderLine, OrderStatus, PaymentMethod, Rider, Shop } from './types'

// Demo store: everything lives in localStorage on this phone.
// This is the one file to replace with a real backend (e.g. Supabase) later.
// Screens only talk to the functions exposed here.

interface State {
  shops: Shop[]
  items: Item[]
  riders: Rider[]
  orders: Order[]
}

interface NewOrder {
  shopId: string
  customerName: string
  customerPhone: string
  landmark: string
  pin?: { lat: number; lng: number }
  lines: OrderLine[]
  payment: PaymentMethod
}

interface Store extends State {
  placeOrder: (o: NewOrder) => Order
  setStatus: (orderId: string, status: OrderStatus) => void
  assignRider: (orderId: string, riderId: string) => void
  toggleItem: (itemId: string) => void
  setPrice: (itemId: string, price: number) => void
  toggleShopOpen: (shopId: string) => void
  resetDemo: () => void
}

const KEY = 'jirani-demo-v1'
const fresh = (): State => ({ shops: seedShops, items: seedItems, riders: seedRiders, orders: [] })

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as State
  } catch {
    /* corrupted storage: start over */
  }
  return fresh()
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load)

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

  const patchOrder = useCallback((orderId: string, patch: Partial<Order>) => {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) => (o.id === orderId ? { ...o, ...patch, updatedAt: Date.now() } : o)),
    }))
  }, [])

  const placeOrder = useCallback(
    (o: NewOrder) => {
      const now = Date.now()
      const shop = state.shops.find((x) => x.id === o.shopId)
      const created: Order = {
        ...o,
        id: `JR-${String(now).slice(-5)}`,
        deliveryFee: shop?.deliveryFee ?? 0,
        status: 'placed',
        createdAt: now,
        updatedAt: now,
      }
      setState((s) => ({ ...s, orders: [created, ...s.orders] }))
      return created
    },
    [state.shops],
  )

  const store = useMemo<Store>(
    () => ({
      ...state,
      placeOrder,
      setStatus: (id, status) => patchOrder(id, { status }),
      assignRider: (id, riderId) => patchOrder(id, { riderId, status: 'assigned' }),
      toggleItem: (itemId) =>
        setState((s) => ({ ...s, items: s.items.map((it) => (it.id === itemId ? { ...it, inStock: !it.inStock } : it)) })),
      setPrice: (itemId, price) =>
        setState((s) => ({ ...s, items: s.items.map((it) => (it.id === itemId ? { ...it, price } : it)) })),
      toggleShopOpen: (shopId) =>
        setState((s) => ({ ...s, shops: s.shops.map((sh) => (sh.id === shopId ? { ...sh, isOpen: !sh.isOpen } : sh)) })),
      resetDemo: () => setState(fresh()),
    }),
    [state, placeOrder, patchOrder],
  )

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}

export const orderTotal = (o: Pick<Order, 'lines' | 'deliveryFee'>) =>
  o.lines.reduce((sum, l) => sum + l.price * l.qty, 0) + o.deliveryFee

export const ksh = (n: number) => `KSh ${n.toLocaleString('en-KE')}`

export const statusLabel: Record<OrderStatus, string> = {
  placed: 'Sent to shop',
  accepted: 'Shop accepted',
  assigned: 'Rider assigned',
  picked_up: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}
