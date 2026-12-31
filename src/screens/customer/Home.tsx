import { useMemo, useState } from 'react'
import { streetOnly } from '../../geo'
import { etaLabel, isActive, ksh, statusLabel, useStore } from '../../store'
import type { Shop, ShopCategory } from '../../types'
import { Icon } from '../../ui/Icon'
import { ShopsMap } from '../../ui/Map'
import { CATEGORIES, ShopCover, coverPhotos } from '../../ui/visuals'
import { AddressSheet } from './AddressSheet'
import { Empty } from '../../ui/kit'
import { Waiting } from '../../ui/SignIn'
import type { CustomerNav } from './CustomerApp'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Home({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const [cat, setCat] = useState<ShopCategory | 'all'>('all')
  const [addrOpen, setAddrOpen] = useState(false)
  const [view, setView] = useState<'list' | 'map'>('list')
  const [picked, setPicked] = useState<string | null>(null)

  const emojisFor = useMemo(() => {
    const m: Record<string, string[]> = {}
    for (const it of store.items) if (it.popular) (m[it.shopId] ??= []).push(it.emoji)
    return m
  }, [store.items])
  const photosFor = useMemo(() => {
    const m: Record<string, string[]> = {}
    for (const s of store.shops) m[s.id] = coverPhotos(store.items.filter((i) => i.shopId === s.id))
    return m
  }, [store.items, store.shops])

  // A shop with nothing on its shelf yet has nothing to order.
  const listed = useMemo(() => {
    const stocked = new Set(store.items.map((i) => i.shopId))
    return store.shops.filter((s) => stocked.has(s.id))
  }, [store.items, store.shops])
  const shops = listed
    .filter((s) => cat === 'all' || s.category === cat)
    .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.distanceKm - b.distanceKm)
  const fastest = [...listed]
    .filter((s) => s.isOpen)
    .sort((a, b) => a.prepMins + (a.rideMins ?? 0) - (b.prepMins + (b.rideMins ?? 0)))
    .slice(0, 4)
  const pickedShop = shops.find((s) => s.id === picked)
  const live = store.myOrders.find(isActive)
  const first = store.profile.name.split(' ')[0]

  return (
    <div className="home">
      <header className="home-head">
        <button className="deliver-to" onClick={() => setAddrOpen(true)}>
          <small>Deliver to</small>
          <span>
            <Icon name="pin" size={18} />
            {store.profile.estate}
            {(store.profile.landmark || streetOnly(store.profile.place, store.profile.estate)) && (
              <em> · {store.profile.landmark || streetOnly(store.profile.place, store.profile.estate)}</em>
            )}
            <Icon name="chevronDown" size={16} />
          </span>
        </button>
        <h1>
          {greeting()}
          {first ? `, ${first}` : ''}
        </h1>
        <button className="search-field" onClick={() => nav.setTab('search')}>
          <Icon name="search" size={20} />
          Search sukuma, gas, cement…
        </button>
      </header>

      {live && (
        <button className="live-order" onClick={() => nav.openOrder(live.id)}>
          <span className="live-pulse" />
          <span className="grow">
            <b>{statusLabel[live.status]}</b>
            <small>
              {store.shops.find((s) => s.id === live.shopId)?.name} · {live.id}
            </small>
          </span>
          <Icon name="chevronRight" />
        </button>
      )}

      {store.status !== 'ready' ? (
        <Waiting />
      ) : listed.length === 0 ? (
        <Empty
          icon="store"
          title="No shops here yet"
          text="Jirani is just starting. Do you run a shop? Be the first in your estate."
          action={
            <button className="btn btn-primary" onClick={nav.openMyShop}>
              Open a shop
            </button>
          }
        />
      ) : (
        <>
      <div className="cats" role="tablist" aria-label="Shop types">
        <button className={`cat ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>
          <span className="cat-circle">✨</span>
          All
        </button>
        {(Object.keys(CATEGORIES) as ShopCategory[]).map((k) => (
          <button key={k} className={`cat ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>
            <span className="cat-circle" style={{ background: CATEGORIES[k].tint }}>
              {CATEGORIES[k].emoji}
            </span>
            {CATEGORIES[k].label}
          </button>
        ))}
      </div>

      {cat === 'all' && fastest.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Fastest to your door</h2>
          </div>
          <div className="hscroll">
            {fastest.map((s) => (
              <button key={s.id} className="mini-shop" onClick={() => nav.openShop(s.id)}>
                <ShopCover category={s.category} emojis={emojisFor[s.id] ?? []} images={photosFor[s.id]} />
                <b>{s.name}</b>
                <small>
                  <Icon name="clock" size={13} /> {etaLabel(s)}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="promo">
        <div>
          <b>From people you know</b>
          <p>The shop brings your order itself, or sends a boda it knows and trusts.</p>
        </div>
        <span className="promo-art" aria-hidden="true">
          🏍️
        </span>
      </div>

      <section>
        <div className="section-head">
          <h2>{cat === 'all' ? 'All shops near you' : CATEGORIES[cat].label}</h2>
          <button className="view-toggle" onClick={() => setView(view === 'list' ? 'map' : 'list')} aria-pressed={view === 'map'}>
            <Icon name={view === 'list' ? 'map' : 'list'} size={16} />
            {view === 'list' ? 'Map' : 'List'}
          </button>
        </div>
        {view === 'map' ? (
          <div className="shops-map">
            <ShopsMap here={store.here} shops={shops} selected={picked} onSelect={setPicked} className="shops-map-canvas" />
            {pickedShop ? (
              <div className="map-card">
                <ShopCard shop={pickedShop} emojis={emojisFor[pickedShop.id] ?? []} images={photosFor[pickedShop.id]} onOpen={() => nav.openShop(pickedShop.id)} compact />
              </div>
            ) : (
              <p className="map-hint">
                {shops.length} {shops.length === 1 ? 'shop' : 'shops'} · tap a pin to see the shop
              </p>
            )}
          </div>
        ) : (
          <div className="shop-list">
            {shops.length === 0 && <p className="hint-line">None of these near you yet.</p>}
            {shops.map((s) => (
              <ShopCard key={s.id} shop={s} emojis={emojisFor[s.id] ?? []} images={photosFor[s.id]} onOpen={() => nav.openShop(s.id)} />
            ))}
          </div>
        )}
      </section>
        </>
      )}

      <AddressSheet open={addrOpen} onClose={() => setAddrOpen(false)} />
    </div>
  )
}

export function ShopCard({ shop, emojis, images, onOpen, compact }: { shop: Shop; emojis: string[]; images?: string[]; onOpen: () => void; compact?: boolean }) {
  return (
    <button className={`shop-card ${shop.isOpen ? '' : 'is-closed'} ${compact ? 'compact' : ''}`} onClick={onOpen}>
      <div className="shop-card-cover">
        <ShopCover category={shop.category} emojis={emojis} images={images} closed={!shop.isOpen} />
        {!shop.isOpen && <span className="closed-tag">Closed{shop.hours ? ` · hours ${shop.hours}` : ''}</span>}
        <span className="eta-tag">{shop.isOpen ? etaLabel(shop) : 'Closed'}</span>
      </div>
      <div className="shop-card-body">
        <div className="row">
          <b>{shop.name}</b>
          <span className="tag">{CATEGORIES[shop.category].label}</span>
        </div>
        <small>{shop.tagline}</small>
        <div className="meta">
          <span>
            <Icon name="pin" size={14} />
            {shop.distanceKm} km · {shop.estate}
          </span>
          <span>
            <Icon name="bike" size={14} />
            {ksh(shop.deliveryFee)}
          </span>
        </div>
      </div>
    </button>
  )
}
