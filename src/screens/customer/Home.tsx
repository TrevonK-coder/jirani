import { useMemo, useState } from 'react'
import { ESTATES } from '../../data/seed'
import { etaLabel, isActive, ksh, statusLabel, useStore } from '../../store'
import type { Shop, ShopCategory } from '../../types'
import { Icon } from '../../ui/Icon'
import { Sheet, useToast } from '../../ui/kit'
import { CATEGORIES, ShopCover } from '../../ui/visuals'
import type { CustomerNav } from './CustomerApp'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function Home({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const [cat, setCat] = useState<ShopCategory | 'all'>('all')
  const [addrOpen, setAddrOpen] = useState(false)
  const [estate, setEstate] = useState(store.profile.estate)
  const [landmark, setLandmark] = useState(store.profile.landmark)

  const emojisFor = useMemo(() => {
    const m: Record<string, string[]> = {}
    for (const it of store.items) if (it.popular) (m[it.shopId] ??= []).push(it.emoji)
    return m
  }, [store.items])

  const shops = store.shops
    .filter((s) => cat === 'all' || s.category === cat)
    .sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.distanceKm - b.distanceKm)
  const fastest = [...store.shops].filter((s) => s.isOpen).sort((a, b) => a.prepMins + a.distanceKm * 4 - (b.prepMins + b.distanceKm * 4)).slice(0, 4)
  const live = store.orders.find(isActive)
  const first = store.profile.name.split(' ')[0]

  return (
    <div className="home">
      <header className="home-head">
        <button className="deliver-to" onClick={() => setAddrOpen(true)}>
          <small>Deliver to</small>
          <span>
            <Icon name="pin" size={18} />
            {store.profile.estate}
            {store.profile.landmark && <em> · {store.profile.landmark}</em>}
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

      {cat === 'all' && (
        <section>
          <div className="section-head">
            <h2>Fastest to your door</h2>
          </div>
          <div className="hscroll">
            {fastest.map((s) => (
              <button key={s.id} className="mini-shop" onClick={() => nav.openShop(s.id)}>
                <ShopCover category={s.category} emojis={emojisFor[s.id] ?? []} />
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
          <b>Your shop's own rider</b>
          <p>Every delivery comes from a boda the shop already knows and trusts.</p>
        </div>
        <span className="promo-art" aria-hidden="true">
          🏍️
        </span>
      </div>

      <section>
        <div className="section-head">
          <h2>{cat === 'all' ? 'All shops near you' : CATEGORIES[cat].label}</h2>
          <small>{shops.length} shops</small>
        </div>
        <div className="shop-list">
          {shops.map((s) => (
            <ShopCard key={s.id} shop={s} emojis={emojisFor[s.id] ?? []} onOpen={() => nav.openShop(s.id)} />
          ))}
        </div>
      </section>

      <Sheet open={addrOpen} onClose={() => setAddrOpen(false)} title="Where should we deliver?">
        <div className="form">
          <label className="field">
            <span>Estate</span>
            <div className="chips wrap">
              {ESTATES.map((e) => (
                <button key={e} className={`chip ${estate === e ? 'on' : ''}`} onClick={() => setEstate(e)}>
                  {e}
                </button>
              ))}
            </div>
          </label>
          <label className="field">
            <span>Landmark (what the rider looks for)</span>
            <textarea rows={2} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Blue gate next to AIC church, 3rd house on the left" />
          </label>
          <button
            className="btn btn-primary btn-block"
            onClick={() => {
              store.saveProfile({ estate, landmark: landmark.trim() })
              setAddrOpen(false)
              toast('Delivery address saved', 'pin')
            }}
          >
            Save address
          </button>
        </div>
      </Sheet>
    </div>
  )
}

export function ShopCard({ shop, emojis, onOpen }: { shop: Shop; emojis: string[]; onOpen: () => void }) {
  return (
    <button className={`shop-card ${shop.isOpen ? '' : 'is-closed'}`} onClick={onOpen}>
      <div className="shop-card-cover">
        <ShopCover category={shop.category} emojis={emojis} closed={!shop.isOpen} />
        {!shop.isOpen && <span className="closed-tag">Closed · opens {shop.hours.split('–')[0].trim()}</span>}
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
