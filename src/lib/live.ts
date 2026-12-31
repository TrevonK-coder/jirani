import type { Session } from '@supabase/supabase-js'
import type { LedgerTx } from '../ledger'
import type { Item, ItemEdit, NewShop, Order, OrderLine, OrderStatus, PaymentMethod, Rider, ShopDetails } from '../types'
import { signOutHere, supabase } from './supabase'

// Real orders, shops and riders in the database, for people who are signed in.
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

export const signOut = signOutHere

export async function saveName(userId: string, name: string) {
  if (name.trim()) await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', userId)
}

/** Database and network errors in plain words. */
export const plain = (msg: string) => {
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) return 'No connection. Check your internet and try again'
  if (/abort/i.test(msg)) return 'Jirani is not answering. Check your internet and try again'
  if (/jwt|refresh token/i.test(msg)) return 'Your sign-in ran out. Sign out, then sign in again'
  if (/items_price_sane|out of range/i.test(msg)) return 'That price is too high'
  if (/items_text_length/i.test(msg)) return 'Use a shorter name'
  if (/shops_fee_sane/i.test(msg)) return 'The delivery fee can be up to KSh 10,000'
  if (/shops_\w+_(length|sane)/i.test(msg)) return 'One of the shop details is too long or too high'
  if (/row-level security|permission denied/i.test(msg)) return 'That was not saved. Only the shop can change this'
  if (/violates|constraint|invalid input|syntax/i.test(msg)) return 'That was not saved. Check what you typed and try again'
  return msg
}
/** True when we can't tell whether the server got the request (no answer came back). */
export const noAnswer = (msg: string) => /^(No connection|Jirani is not answering)/.test(plain(msg))

function friendly(msg: string) {
  if (plain(msg) !== msg) return plain(msg)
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

const ORDER_COLUMNS = `id, shop_id, rider_id, customer_id, code, idempotency_key, status, payment, payment_status, note, till, mpesa_code, refund,
  customer_name, customer_phone, estate, landmark, place, lat, lng,
  delivery_fee_minor, tip_minor, shop_plan, dispatch, created_at, updated_at,
  shops!inner(demo),
  order_lines(item_id, name, unit, emoji, price_minor, qty),
  order_events(to_status, at)`

interface OrderRow {
  id: string
  shop_id: string
  rider_id: string | null
  customer_id: string | null
  code: string
  idempotency_key: string
  status: OrderStatus
  payment: 'mpesa' | 'cash'
  payment_status: Order['paymentStatus']
  note: string | null
  till: string | null
  mpesa_code: string | null
  refund: Order['refund'] | null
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
  order_lines: { item_id: string | null; name: string; unit: string; emoji: string; price_minor: number; qty: number }[]
  order_events: { to_status: OrderStatus; at: string }[]
}

const toOrder = (r: OrderRow): Order => {
  const times: Order['times'] = {}
  // The latest time each step happened (a rider can be changed, which repeats 'assigned').
  for (const e of r.order_events) times[e.to_status] = Math.max(times[e.to_status] ?? 0, Date.parse(e.at))
  const lines: OrderLine[] = r.order_lines.map((l, i) => ({
    itemId: l.item_id ?? `line-${i}`,
    name: l.name,
    unit: l.unit,
    emoji: l.emoji,
    price: l.price_minor / 100,
    qty: l.qty,
  }))
  return {
    id: r.code,
    dbId: r.id,
    customerId: r.customer_id ?? undefined,
    shopId: r.shop_id,
    riderId: r.rider_id ?? undefined,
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
    till: r.till ?? undefined,
    mpesaCode: r.mpesa_code ?? undefined,
    refund: r.refund ?? undefined,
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
  const { data, error } = await supabase.from('orders').select(ORDER_COLUMNS).eq('shops.demo', false).order('created_at', { ascending: false }).limit(100)
  if (error) throw new Error(plain(error.message))
  return (data as unknown as OrderRow[]).map(toOrder)
}

export interface LiveOrderInput {
  shopId: string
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
  const { data, error } = await supabase.rpc('place_order', {
    p_shop: o.shopId,
    p_lines: o.lines.map((l) => ({ item_id: l.itemId, qty: l.qty })),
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
  if (error) throw new Error(plain(error.message))
  const { data: row, error: e2 } = await supabase.from('orders').select(ORDER_COLUMNS).eq('id', data as string).single()
  if (e2 || !row) throw new Error(plain(e2?.message ?? 'failed to fetch')) // saved, but no answer: the caller looks it up
  return toOrder(row as unknown as OrderRow)
}

/** The order made with this checkout key, if an earlier try did get through. */
export async function findOrder(idempotencyKey: string): Promise<Order | null> {
  const { data, error } = await supabase.from('orders').select(ORDER_COLUMNS).eq('idempotency_key', idempotencyKey)
  if (error) throw new Error(plain(error.message))
  const row = (data as unknown as OrderRow[])[0]
  return row ? toOrder(row) : null
}

/** Moves an order along. 'assigned' without a rider means the shop delivers it itself. */
export async function setStatus(dbId: string, status: OrderStatus, riderDbId?: string) {
  const { error } = await supabase.rpc('set_order_status', { p_order: dbId, p_status: status, p_rider: riderDbId ?? null })
  if (error) throw new Error(plain(error.message))
}

/** The customer's M-Pesa code for an order. */
export const sendCodeFor = (dbId: string, code: string) => call<null>('send_mpesa_code', { p_order: dbId, p_code: code })
/** The shop looked at its M-Pesa: the money arrived (this also accepts the order), or it did not. */
export const tillPayment = (dbId: string, arrived: boolean) => call<null>('till_payment', { p_order: dbId, p_arrived: arrived })
/** After a cancel: the shop sent the money back, or it never came. */
export const tillRefund = (dbId: string, sent: boolean) => call<null>('till_refund', { p_order: dbId, p_sent: sent })
/** Owner only. An empty till puts the shop back on cash. */
export const setTill = (shopId: string, till: string) => call<null>('set_shop_till', { p_shop: shopId, p_till: till })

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

// ---------- Running a shop ----------

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(plain(error.message))
  return data as T
}

export const openShop = (s: NewShop) =>
  call<string>('open_shop', {
    p_name: s.name,
    p_owner_name: s.owner,
    p_category: s.category,
    p_estate: s.estate,
    p_phone: s.phone,
    p_lat: s.pin.lat,
    p_lng: s.pin.lng,
  })

/** Shops where this person is staff (their own shops are known by their owner). */
export async function fetchStaffShops(): Promise<string[]> {
  const { data, error } = await supabase.from('user_roles').select('scope_id').eq('scope_type', 'shop').in('role', ['shop_owner', 'shop_staff'])
  if (error) throw new Error(plain(error.message))
  return (data ?? []).map((r) => r.scope_id as string)
}

/** An update that changed no row was refused by the access rules: say so instead of pretending. */
async function changed(q: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const { data, error } = await q
  if (error) throw new Error(plain(error.message))
  if (!data?.length) throw new Error('That was not saved. Only the shop can change this')
}

export const updateShop = (id: string, d: Partial<ShopDetails> & { isOpen?: boolean; plan?: 'commission' }) => {
  const row = {
    name: d.name,
    phone: d.phone,
    hours: d.hours,
    delivery_fee_minor: d.deliveryFee === undefined ? undefined : Math.round(d.deliveryFee * 100),
    min_order_minor: d.minOrder === undefined ? undefined : Math.round(d.minOrder * 100),
    prep_mins: d.prepMins,
    lat: d.pin?.lat,
    lng: d.pin?.lng,
    estate: d.estate,
    is_open: d.isOpen,
    plan: d.plan,
  }
  return changed(supabase.from('shops').update(row).eq('id', id).select('id'))
}

export const addItem = (it: Omit<Item, 'id' | 'inStock'>) =>
  changed(
    supabase
      .from('items')
      .insert({ shop_id: it.shopId, name: it.name, section: it.section, unit: it.unit, price_minor: Math.round(it.price * 100), emoji: it.emoji })
      .select('id'),
  )

export const removeItem = (id: string) => changed(supabase.from('items').delete().eq('id', id).select('id'))

export const updateItem = (id: string, d: Partial<ItemEdit> & { inStock?: boolean }) =>
  changed(
    supabase
      .from('items')
      .update({ name: d.name, unit: d.unit, emoji: d.emoji, section: d.section, price_minor: d.price === undefined ? undefined : Math.round(d.price * 100), in_stock: d.inStock })
      .eq('id', id)
      .select('id'),
  )

// ---------- Riders ----------

export interface LiveRider extends Rider {
  profileId?: string
}

/** Riders this person may see: their shop's, themselves, and whoever brings their order. */
export async function fetchRiders(): Promise<LiveRider[]> {
  const { data, error } = await supabase.from('riders').select('id, shop_id, profile_id, name, phone, plate, online, active')
  if (error) throw new Error(plain(error.message))
  return (data ?? []).map((r) => ({
    id: r.id,
    shopId: r.shop_id ?? 'jirani-pool',
    profileId: r.profile_id ?? undefined,
    name: r.name,
    phone: r.phone,
    plate: r.plate ?? '',
    online: r.online,
    joined: !!r.profile_id,
    removed: !r.active,
  }))
}

export const addRider = (r: Omit<Rider, 'id' | 'online'>) =>
  call<{ id: string; code: string }>('add_rider', { p_shop: r.shopId, p_name: r.name, p_phone: r.phone, p_plate: r.plate || null })
export const riderCode = (riderId: string) => call<string>('rider_code', { p_rider: riderId })
export const removeRider = (riderId: string) => call<null>('remove_rider', { p_rider: riderId })
export async function joinShop(code: string) {
  const r = await call<{ ok: boolean; error?: string }>('join_shop', { p_code: code })
  if (!r.ok) throw new Error(r.error ?? 'That code did not work')
}
export const setRiderOnline = (id: string, online: boolean) => changed(supabase.from('riders').update({ online }).eq('id', id).select('id'))

// ---------- Fees ----------

/** Jirani's fees for this person's shops, from the ledger in the database. */
export async function fetchFees(): Promise<LedgerTx[]> {
  const { data, error } = await supabase
    .from('ledger_transactions')
    .select('id, kind, ref, shop_id, created_at, ledger_entries(account, debit_minor, credit_minor)')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw new Error(plain(error.message))
  return (data ?? []).map((t) => ({
    id: t.id as string,
    kind: t.kind as LedgerTx['kind'],
    ref: t.ref as string,
    shopId: (t.shop_id ?? '') as string,
    at: Date.parse(t.created_at as string),
    lines: (t.ledger_entries as { account: string; debit_minor: number; credit_minor: number }[])
      .map((e) => ({ account: e.account, debit: e.debit_minor, credit: e.credit_minor }))
      .sort((a, b) => b.debit - a.debit), // debit line first, as in src/ledger.ts
  }))
}
