import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { estatePoint } from './geo'
import type { LatLng } from './geo'
import { owedBy } from './ledger'
import type { LedgerTx } from './ledger'
import * as live from './lib/live'
import { fetchCatalogue, supabase } from './lib/supabase'
import type { Catalogue } from './lib/supabase'
import { Ctx, emptyProfile, useDistances } from './store'
import type { Basket, LiveUser, Store } from './store'
import type { CustomerProfile, Order, OrderLine, OrderStatus } from './types'

// The real Jirani: shops, items, riders, orders and fees come from the database, and nothing
// made up is ever shown. Only the basket and the delivery details stay on this phone.
// The database decides what each person may see and change (supabase/migrations/).

const KEY = 'jirani-real-v1'
const noBasket: Basket = { shopId: null, qty: {} }
interface Saved {
  basket: Basket
  profile: CustomerProfile
  /** Key of a checkout that got no answer: it may have gone through. Looked up before trying again. */
  unsure?: string
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { basket: noBasket, ...(JSON.parse(raw) as Partial<Saved>), profile: { ...emptyProfile, ...(JSON.parse(raw) as Partial<Saved>).profile } }
    // First time on this version: keep the name and address people already typed in the old app
    // (it saved them next to the demo). Nothing else from there is used.
    const old = JSON.parse(localStorage.getItem('jirani-demo-v4') ?? 'null') as { profile?: CustomerProfile } | null
    if (old?.profile) return { basket: noBasket, profile: { ...emptyProfile, ...old.profile } }
  } catch {
    /* corrupted or blocked storage: start over */
  }
  return { basket: noBasket, profile: emptyProfile }
}

const sameBasket = (b: Basket, o: Order) =>
  b.shopId === o.shopId && Object.keys(b.qty).length === o.lines.length && o.lines.every((l) => b.qty[l.itemId] === l.qty)

interface Account {
  forUser: string // whose data this is, so one person's orders never show under another's sign-in
  orders: Order[]
  riders: live.LiveRider[]
  staffShops: string[]
  fees: LedgerTx[]
}

export function RealStoreProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>(load)
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [offline, setOffline] = useState(false)
  const [user, setUser] = useState<LiveUser | null>(null)
  const [sessionKnown, setSessionKnown] = useState(false)
  const [account, setAccount] = useState<Account | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const clearNotice = useCallback(() => setNotice(null), [])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved))
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [saved])

  // ---------- Loading ----------
  const loadCatalogue = useCallback(async () => {
    try {
      setCatalogue(await fetchCatalogue())
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [])

  const userRef = useRef<LiveUser | null>(null)
  userRef.current = user
  const asked = useRef(0)
  const shown = useRef(0)
  const loadAccount = useCallback(async () => {
    const id = userRef.current?.id
    if (!id) return
    const n = ++asked.current
    try {
      const [orders, riders, staffShops, fees] = await Promise.all([live.fetchOrders(), live.fetchRiders(), live.fetchStaffShops(), live.fetchFees()])
      // On slow internet an older answer can arrive last: never let it replace a newer one.
      if (n < shown.current) return
      shown.current = n
      if (userRef.current?.id === id) setAccount({ forUser: id, orders, riders, staffShops, fees })
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [])
  const refresh = useCallback(async () => {
    await Promise.all([loadCatalogue(), loadAccount()])
  }, [loadCatalogue, loadAccount])

  useEffect(() => {
    const apply = (s: { user: { id: string; phone?: string; email?: string } } | null) => {
      setUser((u) => (s ? (u?.id === s.user.id ? u : { id: s.user.id, phone: live.toLocal(s.user.phone), email: s.user.email || undefined }) : null))
      setSessionKnown(true)
    }
    supabase.auth
      .getSession()
      .then(({ data }) => apply(data.session))
      .catch(() => apply(null))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => apply(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    void loadCatalogue()
  }, [loadCatalogue])

  useEffect(() => {
    setAccount(null)
    if (!user) return
    void loadAccount()
    let t: ReturnType<typeof setTimeout> | undefined
    const stop = live.watchOrders(() => {
      clearTimeout(t)
      t = setTimeout(() => void loadAccount(), 300) // one refetch for a burst of changes
    })
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [user, loadAccount])

  // Failed requests are retried quietly for a while. Don't leave people looking at "Loading…":
  // after 5 seconds with nothing, say so and offer "Try again" (it clears itself when data arrives).
  const waiting = !catalogue || (!!user && !account)
  useEffect(() => {
    if (!waiting || offline) return
    const t = setTimeout(() => setOffline(true), 5000)
    return () => clearTimeout(t)
  }, [waiting, offline])

  // Live updates can miss a beat on a weak network, and shops open and close: look again when
  // the app comes back to the front, and every 30 seconds while it is on screen.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const every = setInterval(look, 30000)
    document.addEventListener('visibilitychange', look)
    window.addEventListener('online', look)
    const lost = () => setOffline(true)
    window.addEventListener('offline', lost)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('online', look)
      window.removeEventListener('offline', lost)
    }
  }, [refresh])

  // ---------- What the screens see ----------
  const mine = account && account.forUser === user?.id ? account : null
  const here = useMemo<LatLng>(() => saved.profile.pin ?? estatePoint(saved.profile.estate), [saved.profile.pin, saved.profile.estate])
  const list = useMemo(() => catalogue?.shops ?? [], [catalogue])
  const shops = useDistances(list, here)
  const items = useMemo(() => catalogue?.items ?? [], [catalogue])
  const now = useRef({ saved, items, shops, mine })
  now.current = { saved, items, shops, mine }

  // A checkout that got no answer did reach the shop after all: say so, and empty that basket.
  const placing = useRef(false)
  useEffect(() => {
    const first = saved.unsure && !placing.current && mine?.orders.find((o) => o.idempotencyKey === saved.unsure && o.customerId === user?.id)
    if (!first) return
    setSaved((s) => ({ ...s, unsure: undefined, basket: sameBasket(s.basket, first) ? noBasket : s.basket }))
    setNotice(`Your order did go through: ${first.id}. See it in Orders`)
  }, [saved.unsure, mine, user])

  const moves = useRef<Promise<unknown>>(Promise.resolve())
  const waitingMoves = useRef(0)

  const store = useMemo<Store>(() => {
    const orders = mine?.orders ?? []
    const riders = mine?.riders ?? []
    const ledger = mine?.fees ?? []
    const myShopIds = new Set([...list.filter((s) => user && s.ownerId === user.id).map((s) => s.id), ...(mine?.staffShops ?? [])])
    const accountReady = sessionKnown && (!user || (!!mine && !!catalogue))

    /** Do it, then reload; if the database says no, say why and show what is really there. */
    const run = async (job: () => Promise<unknown>, after: () => Promise<unknown> = refresh) => {
      try {
        await job()
        return true
      } catch (e) {
        setNotice(live.plain((e as Error).message))
        if (live.noAnswer((e as Error).message)) setOffline(true)
        return false
      } finally {
        await after()
      }
    }
    /** Moves an order along. The screen changes at once; true only when the database said yes. */
    const move = (id: string, status: OrderStatus, riderId?: string): Promise<boolean> => {
      const o = now.current.mine?.orders.find((x) => x.id === id)
      if (!o?.dbId) return Promise.resolve(false)
      const dbId = o.dbId
      const at = Date.now()
      const patch: Partial<Order> = { status, times: { ...o.times, [status]: at }, updatedAt: at }
      if (status === 'assigned') Object.assign(patch, { riderId, dispatch: 'shop' })
      const put = (next: Order) => setAccount((a) => a && { ...a, orders: a.orders.map((x) => (x.id === id ? next : x)) })
      put({ ...o, ...patch })
      // One at a time, in the order they were tapped: on slow internet "I'll bring it" must not overtake "Accept".
      waitingMoves.current++
      const job = moves.current.then(async () => {
        const ok = await run(
          () => live.setStatus(dbId, status, riderId),
          async () => {
            waitingMoves.current--
          },
        )
        if (!ok) put(o) // back to how it was
        if (!waitingMoves.current || !ok) await refresh()
        return ok
      })
      moves.current = job
      return job
    }
    /** Something about the money: shown only once the database said yes. Waits its turn behind other steps. */
    const act = (id: string, job: (dbId: string) => Promise<unknown>): Promise<boolean> => {
      const dbId = now.current.mine?.orders.find((x) => x.id === id)?.dbId
      if (!dbId) return Promise.resolve(false)
      const done = moves.current.then(() => run(() => job(dbId)))
      moves.current = done
      return done
    }
    const basketLines = (): OrderLine[] => {
      const { basket } = now.current.saved
      return now.current.items
        .filter((i) => i.shopId === basket.shopId && basket.qty[i.id])
        .map((i) => ({ itemId: i.id, name: i.name, unit: i.unit, emoji: i.emoji, price: i.price, qty: basket.qty[i.id] }))
    }
    const notHere = () => {
      throw new Error('This is only in the demo')
    }

    return {
      mode: 'real',
      status: catalogue ? 'ready' : offline ? 'offline' : 'loading',
      accountReady,
      offline,
      retry: () => {
        setOffline(false)
        void refresh()
      },
      user,
      shops,
      items,
      riders,
      orders,
      passes: [],
      ledger,
      basket: saved.basket,
      profile: saved.profile,
      myShops: shops.filter((s) => myShopIds.has(s.id)),
      myRiders: riders.filter((r) => user && r.profileId === user.id && !r.removed),
      myOrders: orders.filter((o) => o.customerId === user?.id),
      notice,
      clearNotice,
      here,
      basketLines,
      signOut: async () => {
        await live.signOut()
        setUser(null)
        setAccount(null)
        // The next person on this phone must not order with this person's name, number and address.
        setSaved({ basket: noBasket, profile: emptyProfile })
      },

      setQty: (shopId, itemId, qty) =>
        setSaved((s) => {
          // One basket = one shop = one rider trip.
          const next = { ...(s.basket.shopId === shopId ? s.basket.qty : {}), [itemId]: Math.min(99, Math.max(0, qty)) }
          if (next[itemId] === 0) delete next[itemId]
          return { ...s, basket: { shopId: Object.keys(next).length ? shopId : null, qty: next } }
        }),
      clearBasket: () => setSaved((s) => ({ ...s, basket: noBasket })),
      saveProfile: (p) => setSaved((s) => ({ ...s, profile: { ...s.profile, ...p } })),
      placeOrder: () => null,
      placeLiveOrder: async (o) => {
        const shopId = now.current.saved.basket.shopId
        const lines = basketLines()
        if (!user) throw new Error('Sign in first')
        if (!shopId || lines.length === 0) throw new Error('Your basket is empty')
        placing.current = true
        try {
          const finish = async (order: Order) => {
            setAccount((a) => a && { ...a, orders: [order, ...a.orders.filter((x) => x.id !== order.id)] })
            setSaved({ profile: o.customer, basket: noBasket })
            if (!now.current.mine) await loadAccount() // just signed in: have the order ready for the next screen
            return order
          }
          // An earlier try got no answer. If it did reach the shop, that is the order: never make a second one.
          let unsure = now.current.saved.unsure
          if (unsure) {
            const first = await live.findOrder(unsure)
            if (first && sameBasket(now.current.saved.basket, first)) return await finish(first)
            if (first) unsure = undefined // that one is done; this is another order
          }
          const idempotencyKey = unsure ?? o.idempotencyKey
          setSaved((s) => ({ ...s, unsure: idempotencyKey }))
          const created = await live
            .placeOrder({
            shopId,
            lines,
            payment: o.payment,
            idempotencyKey,
            name: o.customer.name.slice(0, 80),
            phone: o.customer.phone,
            estate: o.customer.estate,
            landmark: o.customer.landmark,
            pin: o.pin ?? o.customer.pin ?? estatePoint(o.customer.estate),
            place: o.customer.place,
            tip: o.tip,
            note: o.note,
            })
            .catch((e: Error) => {
              // A clear "no" from the database: this key is finished. No answer: keep it.
              if (!live.noAnswer(e.message)) {
                setSaved((s) => ({ ...s, unsure: undefined }))
                void loadCatalogue() // the shop may have changed: closed, sold out, or a till added
              }
              throw e
            })
          void live.saveName(user.id, o.customer.name)
          return await finish(created)
        } finally {
          placing.current = false
        }
      },

      setStatus: (id, status) => move(id, status),
      assignRider: (id, riderId) => move(id, 'assigned', riderId),
      deliverMyself: (id) => move(id, 'assigned'),
      assignPool: () => null, // no Jirani pool riders yet
      sendCode: (id, code) => act(id, (dbId) => live.sendCodeFor(dbId, code)),
      tillPayment: (id, arrived) => act(id, (dbId) => live.tillPayment(dbId, arrived)),
      tillRefund: (id, sent) => act(id, (dbId) => live.tillRefund(dbId, sent)),
      ownsShop: (shopId) => !!user && now.current.shops.find((x) => x.id === shopId)?.ownerId === user.id,
      setTill: async (shopId, till) => {
        await live.setTill(shopId, till)
        await refresh()
      },

      openShop: async (n) => {
        const id = await live.openShop(n)
        await refresh()
        return id
      },
      updateShop: async (shopId, d) => {
        await live.updateShop(shopId, d)
        await refresh()
      },
      toggleItem: (itemId) => {
        const it = now.current.items.find((x) => x.id === itemId)
        if (it) void run(() => live.updateItem(itemId, { inStock: !it.inStock }))
      },
      setPrice: (itemId, price) => run(() => live.updateItem(itemId, { price })),
      updateItem: async (itemId, d) => {
        await live.updateItem(itemId, d)
        await refresh()
      },
      removeItem: (itemId) => run(() => live.removeItem(itemId)),
      addItem: async (item) => {
        await live.addItem(item)
        await refresh()
      },
      toggleShopOpen: async (shopId) => {
        const shop = now.current.shops.find((x) => x.id === shopId)
        return !!shop && run(() => live.updateShop(shopId, { isOpen: !shop.isOpen }))
      },
      hasPass: () => false,
      canOpen: (shopId) => now.current.shops.find((x) => x.id === shopId)?.plan === 'commission',
      buyPass: notHere,
      // The daily pass needs M-Pesa, so for now shops can only move to pay per sale.
      setPlan: (shopId, plan) => {
        if (plan === 'commission') void run(() => live.updateShop(shopId, { plan }))
      },
      feesOwed: (shopId) => owedBy(ledger, shopId),
      payFees: () => null,
      addRider: async (r) => {
        const { code } = await live.addRider(r)
        await refresh()
        return code
      },
      riderCode: (riderId) => live.riderCode(riderId),
      removeRider: async (riderId) => {
        await run(() => live.removeRider(riderId))
      },
      joinShop: async (code) => {
        await live.joinShop(code)
        await refresh()
      },
      toggleRiderOnline: (riderId) => {
        const r = now.current.mine?.riders.find((x) => x.id === riderId)
        return r ? run(() => live.setRiderOnline(riderId, !r.online)) : Promise.resolve(false)
      },
      resetDemo: () => {},
    }
  }, [saved, catalogue, offline, user, sessionKnown, mine, notice, clearNotice, list, shops, items, here, refresh, loadAccount, loadCatalogue])

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
