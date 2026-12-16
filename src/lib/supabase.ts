import { createClient } from '@supabase/supabase-js'
import type { Item, Shop } from '../types'

// Jirani's Supabase project ("jirani", Frankfurt). The publishable key is meant to be
// public: what it can read or change is limited by the rules in supabase/migrations/.
// Never put the secret / service-role key in the app.
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://kupjwgpyhmosujuugsoj.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_w6GW_ckeKkgOBKtWfIasFA_6SydNmR5'

export const supabase = createClient(URL, KEY)

interface ShopRow {
  slug: string
  name: string
  owner_name: string
  tagline: string
  category: Shop['category']
  plan: Shop['plan']
  estate: string
  phone: string
  mpesa_till: string | null
  delivery_fee_minor: number
  min_order_minor: number
  prep_mins: number
  hours: string
  is_open: boolean
  lat: number
  lng: number
}
interface ItemRow {
  id: string
  slug: string | null
  name: string
  emoji: string
  popular: boolean
  section: string
  unit: string
  price_minor: number
  image_url: string | null
  in_stock: boolean
  shops: { slug: string }
}

export interface Catalogue {
  shops: Omit<Shop, 'distanceKm' | 'rideMins'>[]
  items: Item[]
}

/** Shops and items from the database (anyone can read them). Null when offline or on error. */
export async function fetchCatalogue(): Promise<Catalogue | null> {
  const [s, i] = await Promise.all([
    supabase.from('shops').select('slug, name, owner_name, tagline, category, plan, estate, phone, mpesa_till, delivery_fee_minor, min_order_minor, prep_mins, hours, is_open, lat, lng'),
    supabase.from('items').select('id, slug, name, emoji, popular, section, unit, price_minor, image_url, in_stock, shops!inner(slug)'),
  ])
  if (s.error || i.error || !s.data?.length) return null
  return {
    shops: (s.data as ShopRow[]).map((r) => ({
      id: r.slug,
      name: r.name,
      owner: r.owner_name,
      tagline: r.tagline,
      category: r.category,
      plan: r.plan,
      estate: r.estate,
      phone: r.phone,
      mpesaTill: r.mpesa_till ?? undefined,
      deliveryFee: r.delivery_fee_minor / 100,
      minOrder: r.min_order_minor / 100,
      prepMins: r.prep_mins,
      hours: r.hours,
      isOpen: r.is_open,
      lat: r.lat,
      lng: r.lng,
    })),
    items: (i.data as unknown as ItemRow[]).map((r) => ({
      id: r.slug ?? r.id,
      shopId: r.shops.slug,
      name: r.name,
      section: r.section,
      unit: r.unit,
      price: r.price_minor / 100,
      emoji: r.emoji,
      image: r.image_url ?? undefined,
      inStock: r.in_stock,
      popular: r.popular || undefined,
    })),
  }
}
