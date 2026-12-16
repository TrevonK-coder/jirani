import type { ShopCategory } from './types'

// Country settings. Jirani launches in Kenya only, but every money and phone
// rule lives here, not in the screens. Adding a country later means adding
// one entry, not rewriting the app.

export type ShopPlan = 'pass' | 'commission'

export interface Market {
  code: string // ISO 3166 country code
  name: string
  currency: string // ISO 4217
  minorUnits: number // 100 cents to a shilling; money is stored in cents (integers)
  timezone: string
  locale: string
  phone: RegExp // local mobile numbers
  /** Plan 1: flat daily pass, refunded when the shop makes no sale that day. */
  dailyPass: Record<ShopCategory, number> // whole KES
  /** Plan 2: pay per sale. Share of the goods total (not delivery or tips). */
  commissionRate: number
  paymentMethods: string[]
}

export const KENYA: Market = {
  code: 'KE',
  name: 'Kenya',
  currency: 'KES',
  minorUnits: 100,
  timezone: 'Africa/Nairobi',
  locale: 'en-KE',
  phone: /^(?:\+?254|0)[17]\d{8}$/,
  dailyPass: { mboga: 150, general: 150, butchery: 200, gas: 200, hardware: 200 },
  commissionRate: 0.07,
  paymentMethods: ['mpesa', 'cash'],
}

export const MARKET = KENYA

/** Whole shillings to cents. Money is never stored as a decimal. */
export const toMinor = (ksh: number) => Math.round(ksh * MARKET.minorUnits)
export const fromMinor = (minor: number) => minor / MARKET.minorUnits

/**
 * Commission on one delivered order, in cents. M-Pesa only moves whole
 * shillings, so the fee is rounded to the nearest shilling.
 */
export const commissionMinor = (goodsKsh: number) => toMinor(Math.round(goodsKsh * MARKET.commissionRate))

/** Daily goods total above which the daily pass is cheaper than pay-per-sale. */
export const breakEven = (category: ShopCategory) => Math.round(MARKET.dailyPass[category] / MARKET.commissionRate / 50) * 50

export const PLAN_LABEL: Record<ShopPlan, string> = {
  pass: 'Daily pass',
  commission: 'Pay per sale',
}
