import type { ShopPlan } from './market'

// Core data model for Jirani.
// The same shapes are mirrored in supabase/migrations/ so we can swap the
// local demo store for a real backend without touching the screens.

export type Role = 'customer' | 'shop' | 'rider'

export type ShopCategory = 'mboga' | 'hardware' | 'general' | 'butchery' | 'gas'

export interface Shop {
  id: string
  name: string
  owner: string
  category: ShopCategory
  tagline: string
  estate: string // e.g. "Elgon View", "Kapsoya"
  lat: number // where the shop is, on a real road (OpenStreetMap)
  lng: number
  phone: string
  mpesaTill?: string // Buy Goods till; customers pay the shop there. Without one the shop takes cash
  ownerId?: string // real shops: the account that owns it (only the owner may change the till)
  deliveryFee: number // KES, flat per order in v1
  minOrder: number // KES
  prepMins: number // typical time to pack an order
  distanceKm: number // by road from the customer's pin (filled in by the store)
  rideMins?: number // boda ride time from the shop to the customer's pin
  hours: string // "6:30am – 9pm"
  isOpen: boolean
  plan: ShopPlan // 'pass' = flat daily pass; 'commission' = pay a small share of each sale
}

export interface Item {
  id: string
  shopId: string
  name: string
  section: string // "Greens", "Fruits", "Tools"… groups items inside a shop
  unit: string // "bunch", "kg", "piece", "2kg pack"
  price: number // KES
  emoji: string // fallback picture when there is no photo (e.g. items a shop adds itself)
  image?: string // product photo, path under public/ (e.g. "img/items/<id>.webp"); credits in docs/PHOTO_CREDITS.md
  inStock: boolean // "iko / imeisha" – no stock counting in v1
  popular?: boolean
}

// A rider belongs to one shop (the shop's own trusted boda guy), or to the
// Jirani pool (shopId = POOL in src/dispatch.ts): independent riders who take
// a delivery when none of the shop's riders is free.
export interface Rider {
  id: string
  shopId: string
  name: string
  phone: string
  plate: string
  online: boolean
  removed?: boolean // real riders: no longer with the shop; kept for the names on past orders
  joined?: boolean // real riders: signed in with their own account through the shop's code
  lat?: number // pool riders: last known position, for ranking
  lng?: number
  rating?: number
}

export type OrderStatus =
  | 'placed' // customer sent it
  | 'accepted' // shop confirmed and is packing
  | 'assigned' // shop gave it to one of its riders
  | 'picked_up' // rider left the shop
  | 'delivered'
  | 'cancelled'

export type PaymentMethod = 'mpesa_till' | 'cash'

// Customer payment. A till order is 'pending' until the shop says the money arrived ('paid') or did
// not ('failed'): the code the customer types is only a claim. 'refunded' = the shop says it sent it back.
// Cash is 'cash_due' until the rider marks the order delivered.
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cash_due' | 'refunded'

export interface OrderLine {
  itemId: string
  name: string
  unit: string
  emoji: string
  price: number
  qty: number
}

export interface Order {
  id: string // order code people read out, e.g. JR-48213
  dbId?: string // set for real orders stored in the database
  customerId?: string // real orders: the account that placed it
  shopId: string
  riderId?: string
  customerName: string
  customerPhone: string
  estate: string
  landmark: string // "Next to the blue gate, behind AIC church"
  note?: string // "Please pick ripe avocados"
  pin: { lat: number; lng: number } // exact drop-off point the customer set on the map
  place?: string // street name for the pin, e.g. "Ramogi Drive, Elgon View"
  lines: OrderLine[]
  deliveryFee: number
  tip: number
  payment: PaymentMethod
  paymentStatus: PaymentStatus
  till?: string // the shop's till when the order was placed; a later change of till does not touch it
  mpesaCode?: string // typed by the customer; the shop checks it against its own M-Pesa
  refund?: 'due' | 'sent' // cancelled after paying: the shop has to send the money back itself
  idempotencyKey?: string // one per checkout: tapping "Place order" twice makes one order
  dispatch?: 'shop' | 'pool' // who delivers: the shop's own rider or a Jirani pool rider
  plan?: ShopPlan // the shop's plan when the order was placed (decides if a fee is due)
  status: OrderStatus
  times: Partial<Record<OrderStatus, number>> // when each step happened
  createdAt: number
  updatedAt: number
}

export interface CustomerProfile {
  name: string
  phone: string
  estate: string
  landmark: string
  pin?: { lat: number; lng: number } // set on the map; falls back to the estate centre
  place?: string
}

// Daily pass: a shop pays once per day to be open on Jirani.
// 'active' = today's pass; 'used' = past day with at least one sale;
// 'refunded' = past day with no sale, money returned (sale guarantee).
export interface DayPass {
  id: string
  shopId: string
  date: string // YYYY-MM-DD, local day
  price: number // KES
  paidAt: number
  mpesaRef: string
  status: 'active' | 'used' | 'refunded'
}

/** What a person fills in to open a shop. */
export interface NewShop {
  name: string
  owner: string
  category: ShopCategory
  estate: string
  phone: string
  pin: { lat: number; lng: number }
}

/** Shop details the owner can change later. */
export interface ShopDetails {
  name: string
  phone: string
  hours: string
  deliveryFee: number
  minOrder: number
  prepMins: number
  estate: string
  pin: { lat: number; lng: number }
}

/** What a shop can change about an item. */
export interface ItemEdit {
  name: string
  price: number
  unit: string
  emoji: string
  section: string
}
