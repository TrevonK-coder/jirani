import { MARKET } from './market'
import type { DayPass, Order, ShopCategory } from './types'

// Jirani business model: each shop picks one of two plans (src/market.ts).
//  * Daily pass: a flat fee to receive orders all day, no commission. If the
//    shop makes no delivered sale that day, the pass is refunded.
//  * Pay per sale: no daily fee; a small share of each delivered order.
// Prices are a starting point for the pilot; adjust them in src/market.ts.
export const DAILY_PASS: Record<ShopCategory, number> = MARKET.dailyPass

/** Local calendar day as YYYY-MM-DD (not UTC: a Kenyan day ends at Kenyan midnight). */
export const dayKey = (t: number = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const dayLabel = (key: string) => {
  if (key === dayKey()) return 'Today'
  if (key === dayKey(Date.now() - 86400000)) return 'Yesterday'
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short' })
}

export const hadSale = (shopId: string, key: string, orders: Order[]) =>
  orders.some((o) => o.shopId === shopId && o.status === 'delivered' && dayKey(o.times.delivered ?? o.updatedAt) === key)

/** Close out passes from past days: refund the ones with no delivered sale. */
export function settlePasses(passes: DayPass[], orders: Order[]): DayPass[] {
  const today = dayKey()
  return passes.map((p) =>
    p.status === 'active' && p.date < today ? { ...p, status: hadSale(p.shopId, p.date, orders) ? 'used' : 'refunded' } : p,
  )
}
