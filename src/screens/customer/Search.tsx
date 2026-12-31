import { useMemo, useState } from 'react'
import { etaLabel, ksh, useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { Empty, Stepper, useToast } from '../../ui/kit'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import { Waiting } from '../../ui/SignIn'
import type { CustomerNav } from './CustomerApp'

const SUGGESTIONS = ['Sukuma', 'Tomatoes', 'Gas', 'Milk', 'Bread', 'Cement', 'Avocado', 'Beef', 'Water']

export default function Search({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const [q, setQ] = useState('')

  const results = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return []
    const groups: { shopId: string; items: typeof store.items }[] = []
    for (const it of store.items) {
      const hay = `${it.name} ${it.section}`.toLowerCase()
      if (!hay.includes(term)) continue
      let g = groups.find((x) => x.shopId === it.shopId)
      if (!g) groups.push((g = { shopId: it.shopId, items: [] }))
      g.items.push(it)
    }
    // open shops first, then nearest
    return groups.sort((a, b) => {
      const sa = store.shops.find((s) => s.id === a.shopId)!
      const sb = store.shops.find((s) => s.id === b.shopId)!
      return Number(sb.isOpen) - Number(sa.isOpen) || sa.distanceKm - sb.distanceKm
    })
  }, [q, store.items, store.shops])

  return (
    <div className="page search-page">
      <div className="search-top">
        <div className="search-input">
          <Icon name="search" size={20} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="What do you need today?" aria-label="Search items" />
          {q && (
            <button className="icon-btn" onClick={() => setQ('')} aria-label="Clear search">
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
      </div>

      {store.status !== 'ready' && <Waiting />}
      {!q && store.status === 'ready' && store.items.length === 0 && <Empty icon="store" title="No shops here yet" text="When shops open near you, search everything they sell here." />}
      {!q && store.items.length > 0 && (
        <div className="suggest">
          <h2 className="list-h">Try one of these</h2>
          <div className="chips wrap">
            {SUGGESTIONS.map((s) => (
              <button key={s} className="chip" onClick={() => setQ(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {q && store.status === 'ready' && results.length === 0 && <Empty icon="search" title={`No results for "${q}"`} text="Try another word, like 'unga' or 'gas'." />}

      {results.map((g) => {
        const shop = store.shops.find((s) => s.id === g.shopId)!
        return (
          <section key={g.shopId} className="result-group">
            <button className="result-shop" onClick={() => nav.openShop(shop.id)}>
              <b>{shop.name}</b>
              <small>
                {shop.isOpen ? etaLabel(shop) : 'Closed'} · {ksh(shop.deliveryFee)} delivery
              </small>
              <Icon name="chevronRight" size={18} />
            </button>
            {g.items.map((it) => {
              const qty = store.basket.shopId === shop.id ? store.basket.qty[it.id] ?? 0 : 0
              return (
                <div key={it.id} className={`result-item ${it.inStock ? '' : 'out'}`}>
                  <ItemImage image={photoOf(it)} emoji={it.emoji} name={it.name} className="line-pic" />
                  <div className="grow">
                    <b>{it.name}</b>
                    <small>
                      {ksh(it.price)} / {it.unit}
                    </small>
                  </div>
                  {!it.inStock ? (
                    <span className="tag">Imeisha</span>
                  ) : qty ? (
                    <Stepper compact qty={qty} onChange={(n) => store.setQty(shop.id, it.id, n)} label={it.name} />
                  ) : (
                    <button
                      className="add-btn static"
                      disabled={!shop.isOpen}
                      onClick={() => {
                        if (store.basket.shopId && store.basket.shopId !== shop.id) toast(`New basket started at ${shop.name}`, 'refresh')
                        store.setQty(shop.id, it.id, 1)
                      }}
                      aria-label={`Add ${it.name}`}
                    >
                      <Icon name="plus" size={20} stroke={2.5} />
                    </button>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
