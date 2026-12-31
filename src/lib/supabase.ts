import { createClient } from '@supabase/supabase-js'
import type { Item, Shop } from '../types'

// Jirani's Supabase project ("jirani", Frankfurt). The publishable key is meant to be
// public: what it can read or change is limited by the rules in supabase/migrations/.
// Never put the secret / service-role key in the app.
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://kupjwgpyhmosujuugsoj.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_w6GW_ckeKkgOBKtWfIasFA_6SydNmR5'

/** Weak internet can leave a request hanging for minutes. Give up after 20 seconds, so people can try again. */
const LIMIT_MS = 20_000
const patientFetch: typeof fetch = (input, init) => {
  const stop = new AbortController()
  const t = setTimeout(() => stop.abort(), LIMIT_MS)
  const outer = init?.signal
  if (outer?.aborted) stop.abort()
  else outer?.addEventListener('abort', () => stop.abort(), { once: true })
  return fetch(input, { ...init, signal: stop.signal }).finally(() => clearTimeout(t))
}

export const supabase = createClient(URL, KEY, { global: { fetch: patientFetch } })

/** Forgets the sign-in on this phone, even with no internet to tell the server. */
export async function signOutHere() {
  // 'local': other phones signed in to the same account stay signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (!error) return
  const key = `sb-${new globalThis.URL(URL).hostname.split('.')[0]}-auth-token`
  try {
    localStorage.removeItem(key)
  } catch {
    /* storage blocked: nothing was saved either */
  }
}

interface ShopRow {
  id: string
  owner_id: string | null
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
  shop_id: string
  name: string
  emoji: string
  popular: boolean
  section: string
  unit: string
  price_minor: number
  image_url: string | null
  in_stock: boolean
}

export interface Catalogue {
  shops: (Omit<Shop, 'distanceKm' | 'rideMins'> & { ownerId?: string })[]
  items: Item[]
}

/**
 * Real shops and items from the database (anyone can read them; ids are the database ids).
 * Demo rows are left out here and by the access rules. Throws when offline or on error,
 * so "no shops yet" and "no connection" are never confused.
 */
export async function fetchCatalogue(): Promise<Catalogue> {
  const [s, i] = await Promise.all([
    supabase
      .from('shops')
      .select('id, owner_id, name, owner_name, tagline, category, plan, estate, phone, mpesa_till, delivery_fee_minor, min_order_minor, prep_mins, hours, is_open, lat, lng')
      .eq('demo', false)
      .order('created_at'),
    supabase
      .from('items')
      .select('id, shop_id, name, emoji, popular, section, unit, price_minor, image_url, in_stock, shops!inner(demo)')
      .eq('shops.demo', false)
      .order('created_at'),
  ])
  if (s.error || i.error) throw new Error((s.error ?? i.error)!.message)
  return {
    shops: (s.data as ShopRow[]).map((r) => ({
      id: r.id,
      ownerId: r.owner_id ?? undefined,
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
      id: r.id,
      shopId: r.shop_id,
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
