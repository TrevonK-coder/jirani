import type { Item, ShopCategory } from '../types'
import { itemImageUrl, photoOf } from './ItemImage'

export const CATEGORIES: Record<ShopCategory, { label: string; emoji: string; tint: string; deep: string }> = {
  mboga: { label: 'Mama mboga', emoji: '🥬', tint: '#dff3e4', deep: '#1f7a45' },
  butchery: { label: 'Butchery', emoji: '🥩', tint: '#fbe3e1', deep: '#b23a33' },
  general: { label: 'Duka', emoji: '🛒', tint: '#fff0d6', deep: '#b8700f' },
  gas: { label: 'Gas & water', emoji: '🔥', tint: '#e2edfb', deep: '#2a5fb0' },
  hardware: { label: 'Hardware', emoji: '🔨', tint: '#ece8f7', deep: '#5b4a9e' },
}

/** Up to 3 product photos for a shop cover: popular items first, then the rest of the shelf. */
export function coverPhotos(items: Item[], max = 3): string[] {
  const withPhoto = items.filter((i) => i.inStock).map((i) => ({ i, p: photoOf(i) })).filter((x) => x.p)
  withPhoto.sort((a, b) => Number(!!b.i.popular) - Number(!!a.i.popular))
  return withPhoto.slice(0, max).map((x) => x.p as string)
}

/**
 * Shop cover made from the shop's own products: a collage of product photos
 * (one big, two stacked) when there are photos, else the floating-emoji cover.
 */
export function ShopCover({ category, emojis, images, size = 'md', closed }: { category: ShopCategory; emojis: string[]; images?: string[]; size?: 'md' | 'lg'; closed?: boolean }) {
  const c = CATEGORIES[category]
  if (images && images.length) {
    const pics = images.slice(0, 3)
    return (
      <div className={`cover cover-${size} cover-photos cover-n${pics.length} ${closed ? 'cover-closed' : ''}`} style={{ background: c.tint }} aria-hidden="true">
        {pics.map((src, i) => (
          <img key={src} className={`cover-ph cover-ph${i}`} src={itemImageUrl(src)} alt="" loading={size === 'lg' ? 'eager' : 'lazy'} decoding="async" draggable={false} />
        ))}
      </div>
    )
  }
  const picks = (emojis.length ? emojis : [c.emoji]).slice(0, 4)
  while (picks.length < 4) picks.push(picks[picks.length % Math.max(1, picks.length)] ?? c.emoji)
  return (
    <div className={`cover cover-${size} ${closed ? 'cover-closed' : ''}`} style={{ background: c.tint }} aria-hidden="true">
      <span className="cover-blob" style={{ background: c.deep }} />
      {picks.map((e, i) => (
        <span key={i} className={`cover-e cover-e${i}`}>
          {e}
        </span>
      ))}
    </div>
  )
}
