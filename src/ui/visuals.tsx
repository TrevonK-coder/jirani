import type { ShopCategory } from '../types'

export const CATEGORIES: Record<ShopCategory, { label: string; emoji: string; tint: string; deep: string }> = {
  mboga: { label: 'Mama mboga', emoji: '🥬', tint: '#dff3e4', deep: '#1f7a45' },
  butchery: { label: 'Butchery', emoji: '🥩', tint: '#fbe3e1', deep: '#b23a33' },
  general: { label: 'Duka', emoji: '🛒', tint: '#fff0d6', deep: '#b8700f' },
  gas: { label: 'Gas & water', emoji: '🔥', tint: '#e2edfb', deep: '#2a5fb0' },
  hardware: { label: 'Hardware', emoji: '🔨', tint: '#ece8f7', deep: '#5b4a9e' },
}

/** Shop cover made from the shop's own products: no photos needed for the demo. */
export function ShopCover({ category, emojis, size = 'md', closed }: { category: ShopCategory; emojis: string[]; size?: 'md' | 'lg'; closed?: boolean }) {
  const c = CATEGORIES[category]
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
