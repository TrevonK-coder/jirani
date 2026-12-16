import { useState } from 'react'
import { itemPhoto } from '../data/seed'

/** Resolve a photo path (relative to public/) against Vite's base ('./'). */
export function itemImageUrl(image?: string) {
  return image ? import.meta.env.BASE_URL + image : undefined
}

/** Photo for an item or order line: its own `image`, else the seeded photo for that id. */
export function photoOf(it: { image?: string; id?: string; itemId?: string }) {
  return it.image ?? itemPhoto(it.id ?? it.itemId ?? '')
}

/**
 * Product photo with an emoji fallback. Items a shop adds itself have no photo,
 * and a photo that fails to load also falls back to the emoji.
 * `size`: tile (shop grid), line (48px list picture), thumb (small round chip).
 */
export function ItemImage({
  image,
  emoji,
  name,
  size = 'line',
  className = '',
}: {
  image?: string
  emoji: string
  name: string
  size?: 'tile' | 'line' | 'thumb'
  className?: string
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const src = itemImageUrl(image)
  const show = src && failed !== src
  return (
    <span className={`item-img item-img-${size} ${show ? 'has-photo' : 'is-emoji'} ${className}`}>
      {show ? (
        <img src={src} alt={name} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} />
      ) : (
        <span className="item-img-emoji" role="img" aria-label={name}>
          {emoji}
        </span>
      )}
    </span>
  )
}
