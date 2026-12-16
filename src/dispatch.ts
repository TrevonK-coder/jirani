import { haversineKm } from './geo'
import type { Order, Rider, Shop } from './types'

// Who delivers an order:
//   1. the shop's own riders (always first, the shop picks one);
//   2. if none of them is free, the Jirani boda pool: independent riders
//      ranked by a weighted score, not simply the closest one.
// The weights are a starting point; tune them with real trips.

export const POOL = 'jirani-pool' // Rider.shopId for independent riders

export const WEIGHTS = {
  proximity: 0.35,
  eta: 0.25,
  workload: 0.15,
  vehicle: 0.15,
  quality: 0.1,
}

const busy = (r: Rider, orders: Order[]) => orders.some((o) => o.riderId === r.id && (o.status === 'assigned' || o.status === 'picked_up'))

export const freeShopRiders = (shop: Shop, riders: Rider[], orders: Order[]) =>
  riders.filter((r) => r.shopId === shop.id && r.online && !busy(r, orders))

export interface Ranked {
  rider: Rider
  km: number
  mins: number
  score: number
}

/** Rank online, free pool riders for a pickup at this shop (best first). */
export function rankPool(shop: Shop, riders: Rider[], orders: Order[], today = Date.now()): Ranked[] {
  const dayStart = new Date(today).setHours(0, 0, 0, 0)
  return riders
    .filter((r) => r.shopId === POOL && r.online && r.lat != null && r.lng != null && !busy(r, orders))
    .map((rider) => {
      const km = haversineKm(shop, { lat: rider.lat!, lng: rider.lng! }) * 1.35 // straight line to rough road distance
      const mins = Math.max(2, Math.round(km * 3))
      const tripsToday = orders.filter((o) => o.riderId === rider.id && o.status === 'delivered' && (o.times.delivered ?? 0) >= dayStart).length
      const score =
        WEIGHTS.proximity * Math.max(0, 1 - km / 6) +
        WEIGHTS.eta * Math.max(0, 1 - mins / 20) +
        WEIGHTS.workload * Math.max(0, 1 - tripsToday / 10) +
        WEIGHTS.vehicle * 1 + // all pool riders are on bodas for now
        WEIGHTS.quality * ((rider.rating ?? 4.5) - 3) / 2
      return { rider, km: Math.round(km * 10) / 10, mins, score: Math.round(score * 100) / 100 }
    })
    .sort((a, b) => b.score - a.score)
}
