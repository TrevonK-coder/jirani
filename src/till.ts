import type { Order } from './types'

// Paying the shop's own M-Pesa till. Jirani is not connected to M-Pesa and never holds the money:
// the customer pays the till in their own M-Pesa and types the code, and the shop says whether the
// money arrived. The database checks the same things (supabase/migrations/20261231170000_till_payments.sql).

/** Why this can't be a till number, or '' when it can. Buy Goods tills have 5 to 7 digits. */
export const tillProblem = (typed: string) => {
  const d = typed.replace(/[\s-]/g, '')
  if (/^(\+?254|0)[17]\d{8}$/.test(d)) return 'That is a phone number. Type the till number, 5 to 7 digits'
  if (/^\d{5,7}$/.test(d)) return ''
  return 'A till number has 5 to 7 digits'
}
export const cleanTill = (typed: string) => typed.replace(/[\s-]/g, '')

/**
 * The M-Pesa code in what the customer typed or pasted: the code alone, or the whole message
 * ("UJ30B8MY6N Confirmed. Ksh255.00 paid to …"). 10 letters and numbers, at least one of each.
 */
export const findCode = (typed: string): string | null => {
  const ok = (s: string) => /^[A-Z0-9]{10}$/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)
  const all = typed.toUpperCase()
  const alone = all.replace(/\s/g, '')
  if (ok(alone)) return alone
  return all.split(/[^A-Z0-9]+/).find(ok) ?? null
}

type Paid = Pick<Order, 'payment' | 'paymentStatus' | 'status' | 'mpesaCode' | 'refund'>

export const byTill = (o: Pick<Order, 'payment'>) => o.payment === 'mpesa_till'
/** Placed, and the customer still has to pay (or has to look again: the shop did not find the money). */
export const needsPayment = (o: Paid) => byTill(o) && o.status === 'placed' && (o.paymentStatus === 'failed' || (o.paymentStatus === 'pending' && !o.mpesaCode))
/** The customer sent a code and the shop has not looked yet. */
export const needsCheck = (o: Paid) => byTill(o) && o.status === 'placed' && o.paymentStatus === 'pending' && !!o.mpesaCode

/** What the shop pays the rider for one delivery: the customer paid it into the till with the rest. */
export const riderPay = (o: Pick<Order, 'deliveryFee' | 'tip'>) => o.deliveryFee + (o.tip || 0)
