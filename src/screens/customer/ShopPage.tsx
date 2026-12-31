import { useEffect, useMemo, useRef, useState } from 'react'
import { etaLabel, ksh, useStore } from '../../store'
import type { Item } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, Empty, Stepper, useToast } from '../../ui/kit'
import { CATEGORIES, ShopCover, coverPhotos } from '../../ui/visuals'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { SpotMap } from '../../ui/Map'
import { DirectionsButton } from '../../ui/Directions'
import type { CustomerNav } from './CustomerApp'

export default function ShopPage({ shopId, nav }: { shopId: string; nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const shop = store.shops.find((s) => s.id === shopId)
  const items = useMemo(() => store.items.filter((i) => i.shopId === shopId), [store.items, shopId])
  const [activeSection, setActiveSection] = useState('Popular')
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({})
  const [scrolled, setScrolled] = useState(false)

  const sections = useMemo(() => {
    const out: { name: string; items: Item[] }[] = []
    const popular = items.filter((i) => i.popular && i.inStock)
    if (popular.length) out.push({ name: 'Popular', items: popular })
    for (const it of items) {
      let s = out.find((x) => x.name === it.section)
      if (!s) out.push((s = { name: it.section, items: [] }))
      s.items.push(it)
    }
    return out
  }, [items])

  // Highlight the section tab for whatever is on screen
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 160)
      let current = sections[0]?.name
      for (const s of sections) {
        const el = sectionRefs.current[s.name]
        if (el && el.getBoundingClientRect().top < 140) current = s.name
      }
      if (current) setActiveSection(current)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [sections])

  if (!shop)
    return (
      <>
        <AppBar title="Shop" onBack={nav.back} />
        <Empty icon="store" title="This shop is not here any more" action={<button className="btn btn-primary" onClick={() => nav.setTab('home')}>See other shops</button>} />
      </>
    )
  const cat = CATEGORIES[shop.category]
  const otherBasket = store.basket.shopId && store.basket.shopId !== shop.id ? store.shops.find((s) => s.id === store.basket.shopId) : null
  const qtyOf = (id: string) => (store.basket.shopId === shop.id ? store.basket.qty[id] ?? 0 : 0)

  const add = (item: Item, qty: number) => {
    if (otherBasket && qty > 0) toast(`New basket started at ${shop.name}`, 'refresh')
    store.setQty(shop.id, item.id, qty)
  }

  const jump = (name: string) => {
    const el = sectionRefs.current[name]
    if (el) window.scrollTo({ top: el.offsetTop - 110, behavior: 'smooth' })
  }

  return (
    <div className="shop-page">
      <div className={`float-bar ${scrolled ? 'solid' : ''}`}>
        <button className="round-btn" onClick={nav.back} aria-label="Back">
          <Icon name="back" />
        </button>
        <span className="float-title">{shop.name}</span>
        <button className="round-btn" onClick={() => nav.setTab('search')} aria-label="Search">
          <Icon name="search" />
        </button>
      </div>

      <ShopCover category={shop.category} emojis={items.filter((i) => i.popular).map((i) => i.emoji)} images={coverPhotos(items)} size="lg" closed={!shop.isOpen} />

      <div className="shop-info">
        <span className="tag" style={{ background: cat.tint, color: cat.deep }}>
          {cat.emoji} {cat.label}
        </span>
        <h1>{shop.name}</h1>
        <p>{shop.tagline}</p>
        <div className="info-grid">
          <div>
            <b>{shop.isOpen ? etaLabel(shop) : 'Closed'}</b>
            <small>Delivery time</small>
          </div>
          <div>
            <b>{ksh(shop.deliveryFee)}</b>
            <small>Delivery fee</small>
          </div>
          <div>
            <b>{shop.distanceKm} km</b>
            <small>{shop.estate}</small>
          </div>
        </div>
        <div className="trust">
          <Icon name="shield" size={20} />
          <span>
            Delivered by <b>{shop.owner} or their own rider</b>
            {shop.hours ? ` · Open ${shop.hours}` : ''}
          </span>
        </div>
        <DirectionsButton className="where" to={shop} toLabel={shop.name} mode="place" ariaLabel={`Open ${shop.name} in Google Maps or Apple Maps`}>
          <SpotMap point={shop} shop={shop} className="where-map" />
          <span className="where-label">
            <Icon name="pin" size={16} /> {shop.estate}, Eldoret · <u>Open in maps</u>
          </span>
        </DirectionsButton>
        {!shop.isOpen && <p className="notice">This shop is closed right now. You can look around and order when it opens.</p>}
        {otherBasket && (
          <p className="notice notice-info">
            Your basket has items from {otherBasket.name}. Adding items here starts a new basket.
          </p>
        )}
      </div>

      <nav className="section-tabs" aria-label="Sections">
        {sections.map((s) => (
          <button key={s.name} className={activeSection === s.name ? 'on' : ''} onClick={() => jump(s.name)}>
            {s.name}
          </button>
        ))}
      </nav>

      {sections.map((s) => (
        <section key={s.name} ref={(el) => void (sectionRefs.current[s.name] = el)} className="item-section">
          <h2>{s.name}</h2>
          <div className="item-grid">
            {s.items.map((item) => (
              <ItemTile key={item.id} item={item} qty={qtyOf(item.id)} disabled={!shop.isOpen} onQty={(q) => add(item, q)} />
            ))}
          </div>
        </section>
      ))}
      <p className="fine">
        {shop.minOrder > 0 ? `Minimum order ${ksh(shop.minOrder)} · ` : ''}Prices set by {shop.owner} and may change daily
      </p>
    </div>
  )
}

function ItemTile({ item, qty, disabled, onQty }: { item: Item; qty: number; disabled: boolean; onQty: (q: number) => void }) {
  const out = !item.inStock
  return (
    <div className={`tile ${out ? 'tile-out' : ''} ${qty ? 'tile-in' : ''}`}>
      <div className="tile-pic">
        <ItemImage image={photoOf(item)} emoji={item.emoji} name={item.name} size="tile" />
        {out ? (
          <span className="tile-badge">Imeisha</span>
        ) : qty ? (
          <div className="tile-stepper">
            <Stepper qty={qty} onChange={onQty} compact label={item.name} />
          </div>
        ) : (
          <button className="add-btn" disabled={disabled} onClick={() => onQty(1)} aria-label={`Add ${item.name}`}>
            <Icon name="plus" size={20} stroke={2.5} />
          </button>
        )}
      </div>
      <b className="tile-price">{ksh(item.price)}</b>
      <span className="tile-name">{item.name}</span>
      <small>per {item.unit}</small>
    </div>
  )
}
