import type { Session } from '@supabase/supabase-js'
import type { Order, OrderLine, OrderStatus, PaymentMethod } from '../types'
import { supabase } from './supabase'

// Real orders in the database, for people who signed in with their phone number.
// Everything here goes through the database rules: a customer only gets their own
// orders, a shop its own, a rider the ones given to them.

/** '0712 345 678' or '+254712345678' -> '+254712345678' (what Supabase phone sign-in expects). */
export const toE164 = (phone: string) => {
  const d = phone.replace(/\D/g, '')
  if (d.startsWith('254')) return `+${d}`
  if (d.startsWith('0')) return `+254${d.slice(1)}`
  return `+254${d}`
}

/** '+254712345678' -> '0712345678' */
export const toLocal = (phone?: string) => {
  const d = (phone ?? '').replace(/\D/g, '')
  return d.startsWith('254') ? `0${d.slice(3)}` : d
}

export async function sendCode(phone: string) {
  const { error } = await supabase.auth.signInWithOtp({ phone: toE164(phone) })
  if (error) throw new Error(friendly(error.message))
}

export async function verifyCode(phone: string, code: string): Promise<Session> {
  const { data, error } = await supabase.auth.verifyOtp({ phone: toE164(phone), token: code.trim(), type: 'sms' })
  if (error || !data.session) throw new Error(friendly(error?.message ?? 'Wrong code'))
  return data.session
}

/**
 * New account with email and password, then signed in. The "signup" Edge Function makes the
 * account (no confirmation email: see supabase/functions/signup).
 */
export async function signUpEmail(email: string, password: string): Promise<Session> {
  const res = await supabase.functions.invoke('signup', { body: { email: email.trim().toLowerCase(), password } })
  if (res.error) {
    let msg = 'Could not create the account. Check your connection and try again'
    try {
      const body = await (res.error as { context?: Response }).context?.json()
      if (body?.error) msg = body.error
    } catch {
      /* keep the general message */
    }
    throw new Error(msg)
  }
  return signInEmail(email, password)
}

export async function signInEmail(email: string, password: string): Promise<Session> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
  if (error || !data.session) throw new Error(friendly(error?.message ?? 'Could not sign in'))
  return data.session
}

export const signOut = () => supabase.auth.signOut()

export async function saveName(userId: string, name: string) {
  if (name.trim()) await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', userId)
}

function friendly(msg: string) {
  if (/provider|unsupported phone|sms/i.test(msg) && /disabled|not enabled|unsupported|provider/i.test(msg))
    return 'Phone sign-in is not switched on yet in Supabase'
  if (/email address .* is invalid/i.test(msg)) return 'That email address does not look right'
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password'
  if (/not confirmed/i.test(msg)) return 'Confirm your email first: open the link we sent you'
  if (/already registered/i.test(msg)) return 'That email already has an account. Sign in instead'
  if (/not authorized/i.test(msg)) return 'We could not send the confirmation email to that address yet'
  if (/password should/i.test(msg)) return 'Use a password of at least 6 characters'
  if (/expired|invalid/i.test(msg)) return 'That code is wrong or has expired'
  if (/rate|too many|seconds/i.test(msg)) return 'Too many tries. Wait a minute and try again'
  return msg
}

// ---------- Orders ----------

const ORDER_COLUMNS = `id, code, idempotency_key, status, payment, payment_status, note,
  customer_name, customer_phone, estate, landmark, place, lat, lng,
  delivery_fee_minor, tip_minor, shop_plan, dispatch, created_at, updated_at,
  shops!inner(slug), riders(slug),
  order_lines(name, unit, emoji, price_minor, qty, items(slug)),
  order_events(to_status, at)`

interface OrderRow {
  id: string
  code: string
  idempotency_key: string
  status: OrderStatus
  payment: 'mpesa' | 'cash'
  payment_status: Order['paymentStatus']
  note: string | null
  customer_name: string
  customer_phone: string
  estate: string
  landmark: string
  place: string | null
  lat: number
  lng: number
  delivery_fee_minor: number
  tip_minor: number
  shop_plan: Order['plan']
  dispatch: Order['dispatch'] | null
  created_at: string
  updated_at: string
  shops: { slug: string }
  riders: { slug: string | null } | null
  order_lines: { name: string; unit: string; emoji: string; price_minor: number; qty: number; items: { slug: string | null } | null }[]
  order_events: { to_status: OrderStatus; at: string }[]
}

const toOrder = (r: OrderRow): Order => {
  const times: Order['times'] = {}
  for (const e of r.order_events) times[e.to_status] = Date.parse(e.at)
  const lines: OrderLine[] = r.order_lines.map((l, i) => ({
    itemId: l.items?.slug ?? `line-${i}`,
    name: l.name,
    unit: l.unit,
    emoji: l.emoji,
    price: l.price_minor / 100,
    qty: l.qty,
  }))
  return {
    id: r.code,
    dbId: r.id,
    shopId: r.shops.slug,
    riderId: r.riders?.slug ?? undefined,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    estate: r.estate,
    landmark: r.landmark,
    note: r.note ?? undefined,
    pin: { lat: r.lat, lng: r.lng },
    place: r.place ?? undefined,
    lines,
    deliveryFee: r.delivery_fee_minor / 100,
    tip: r.tip_minor / 100,
    payment: r.payment === 'mpesa' ? 'mpesa_till' : 'cash',
    paymentStatus: r.payment_status,
    idempotencyKey: r.idempotency_key,
    dispatch: r.dispatch ?? undefined,
    plan: r.shop_plan,
    status: r.status,
    times: { placed: Date.parse(r.created_at), ...times },
    createdAt: Date.parse(r.created_at),
    updatedAt: Date.parse(r.updated_at),
  }
}

/** Every order this person may see (the database decides), newest first. */
export async function fetchOrders(): Promise<Order[]> {
  const { data, error } = await supabase.from('orders').select(ORDER_COLUMNS).order('created_at', { ascending: false }).limit(100)
  if (error) throw new Error(error.message)
  return (data as unknown as OrderRow[]).map(toOrder)
}

/** Rider slug -> database id, for the riders this person may see. */
export async function fetchRiderIds(): Promise<Record<string, string>> {
  const { data } = await supabase.from('riders').select('id, slug')
  return Object.fromEntries((data ?? []).filter((r) => r.slug).map((r) => [r.slug as string, r.id as string]))
}

/** Slug -> database id for a shop and its items (needed to place an order). */
async function catalogueIds(shopSlug: string) {
  const { data, error } = await supabase.from('shops').select('id, items(id, slug)').eq('slug', shopSlug).single()
  if (error || !data) throw new Error('This shop is not in the database yet')
  const items = Object.fromEntries((data.items as { id: string; slug: string | null }[]).filter((i) => i.slug).map((i) => [i.slug, i.id]))
  return { shopId: data.id as string, items }
}

export interface LiveOrderInput {
  shopSlug: string
  lines: OrderLine[]
  payment: PaymentMethod
  idempotencyKey: string
  name: string
  phone: string
  estate: string
  landmark: string
  pin: { lat: number; lng: number }
  place?: string
  tip: number
  note?: string
}

/** Place an order through the database. Prices come from the database, not from this phone. */
export async function placeOrder(o: LiveOrderInput): Promise<Order> {
  const ids = await catalogueIds(o.shopSlug)
  const lines = o.lines.map((l) => {
    const id = ids.items[l.itemId]
    if (!id) throw new Error(`${l.name} is not in the shop's live list`)
    return { item_id: id, qty: l.qty }
  })
  const { data, error } = await supabase.rpc('place_order', {
    p_shop: ids.shopId,
    p_lines: lines,
    p_payment: o.payment === 'mpesa_till' ? 'mpesa' : 'cash',
    p_idempotency_key: o.idempotencyKey,
    p_customer_name: o.name,
    p_customer_phone: o.phone,
    p_estate: o.estate,
    p_landmark: o.landmark,
    p_lat: o.pin.lat,
    p_lng: o.pin.lng,
    p_place: o.place ?? null,
    p_tip_minor: Math.round(o.tip * 100),
    p_note: o.note?.trim() || null,
  })
  if (error) throw new Error(error.message)
  const { data: row, error: e2 } = await supabase.from('orders').select(ORDER_COLUMNS).eq('id', data as string).single()
  if (e2 || !row) throw new Error(e2?.message ?? 'Order saved, but could not be read back')
  return toOrder(row as unknown as OrderRow)
}

export async function setStatus(dbId: string, status: OrderStatus, riderDbId?: string) {
  const { error } = await supabase.rpc('set_order_status', { p_order: dbId, p_status: status, p_rider: riderDbId ?? null })
  if (error) throw new Error(error.message)
}

/** Calls back whenever an order this person can see changes. Returns an unsubscribe function. */
export function watchOrders(onChange: () => void) {
  const ch = supabase
    .channel(`orders-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
    .subscribe()
  return () => {
    void supabase.removeChannel(ch)
  }
}
