// Core data model for Jirani.
// The same shapes are mirrored in supabase/schema.sql so we can swap the
// local demo store for a real backend without touching the screens.

export type Role = 'customer' | 'shop' | 'rider'

export type ShopCategory = 'mboga' | 'hardware' | 'general' | 'butchery'

export interface Shop {
  id: string
  name: string
  owner: string
  category: ShopCategory
  estate: string // e.g. "Elgon View", "Kapsoya"
  phone: string
  mpesaTill?: string // customer pays straight to the shop's till in v1
  deliveryFee: number // KES, flat per order in v1
  isOpen: boolean
}

export interface Item {
  id: string
  shopId: string
  name: string
  unit: string // "bunch", "kg", "piece", "2kg pack"
  price: number // KES
  inStock: boolean // "iko / imeisha" – no stock counting in v1
}

// A rider belongs to one shop: the shop's own trusted boda guy.
export interface Rider {
  id: string
  shopId: string
  name: string
  phone: string
  plate: string
}

export type OrderStatus =
  | 'placed' // customer sent it
  | 'accepted' // shop confirmed
  | 'assigned' // shop gave it to one of its riders
  | 'picked_up' // rider left the shop
  | 'delivered'
  | 'cancelled'

export type PaymentMethod = 'mpesa_till' | 'cash'

export interface OrderLine {
  itemId: string
  name: string
  unit: string
  price: number
  qty: number
}

export interface Order {
  id: string
  shopId: string
  riderId?: string
  customerName: string
  customerPhone: string
  landmark: string // "Next to the blue gate, behind AIC church"
  pin?: { lat: number; lng: number }
  lines: OrderLine[]
  deliveryFee: number
  payment: PaymentMethod
  status: OrderStatus
  createdAt: number
  updatedAt: number
}
