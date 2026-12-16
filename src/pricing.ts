import type { DayPass, Order, ShopCategory } from './types'

// Jirani business model: shops pay a flat DAILY PASS to receive orders.
// No commission on sales. If the shop makes no delivered sale that day,
// the pass is refunded (the "sale guarantee").
// Prices are a starting point for the pilot; adjust here only.
export const DAILY_PASS: Record<ShopCategory, number> = {
  mboga: 150,
  general: 150,
  butchery: 200,
  gas: 200,
  hardware: 200,
}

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
