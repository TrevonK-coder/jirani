import { ksh, subtotal, useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import { AppBar, Empty, Stepper } from '../../ui/kit'
import { ItemImage, photoOf } from '../../ui/ItemImage'
import type { CustomerNav } from './CustomerApp'

export default function BasketPage({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const lines = store.basketLines()
  const shop = store.shops.find((s) => s.id === store.basket.shopId)

  if (!shop || lines.length === 0) {
    return (
      <>
        <AppBar title="Basket" onBack={nav.back} />
        <Empty icon="box" title="Your basket is empty" text="Add items from a shop near you." action={<button className="btn btn-primary" onClick={() => nav.setTab('home')}>Browse shops</button>} />
      </>
    )
  }

  // The shop may run out while something sits in the basket: that line has to go before ordering.
  const isOut = (id: string) => store.items.find((i) => i.id === id)?.inStock === false
  const out = lines.filter((l) => isOut(l.itemId))
  const sub = subtotal(lines.filter((l) => !isOut(l.itemId)))
  const short = Math.max(0, shop.minOrder - sub)
  const pct = Math.min(100, (sub / shop.minOrder) * 100)

  return (
    <div className="page">
      <AppBar
        title="Basket"
        subtitle={shop.name}
        onBack={nav.back}
        right={
          <button className="text-btn danger" onClick={store.clearBasket}>
            Clear
          </button>
        }
      />

      {out.length > 0 && (
        <div className="card sold-out">
          <p>
            <b>{out.map((l) => l.name).join(', ')}</b> {out.length === 1 ? 'is' : 'are'} sold out (imeisha).
          </p>
          <button className="btn btn-soft btn-block" onClick={() => out.forEach((l) => store.setQty(shop.id, l.itemId, 0))}>
            Take out {out.length === 1 ? 'this item' : 'these items'}
          </button>
        </div>
      )}
      {out.length < lines.length && short > 0 && (
        <div className="card min-order">
          <div className="row">
            <span>
              Add <b>{ksh(short)}</b> more to reach the {ksh(shop.minOrder)} minimum
            </span>
          </div>
          <div className="bar">
            <span style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <div className="card lines">
        {lines.map((l) => (
          <div className={`line ${isOut(l.itemId) ? 'out' : ''}`} key={l.itemId}>
            <ItemImage image={photoOf(l)} emoji={l.emoji} name={l.name} className="line-pic" />
            <div className="grow">
              <b>{l.name}</b>
              <small>
                {ksh(l.price)} / {l.unit}
              </small>
            </div>
            <div className="line-right">
              <b>{ksh(l.price * l.qty)}</b>
              <Stepper qty={l.qty} onChange={(q) => store.setQty(shop.id, l.itemId, q)} compact label={l.name} />
            </div>
          </div>
        ))}
        <button className="add-more" onClick={() => nav.openShop(shop.id)}>
          <Icon name="plus" size={18} /> Add more from {shop.name}
        </button>
      </div>

      <div className="card totals">
        <div className="row">
          <span>Items</span>
          <span>{ksh(sub)}</span>
        </div>
        <div className="row muted">
          <span>Delivery by {shop.owner}'s rider</span>
          <span>{ksh(shop.deliveryFee)}</span>
        </div>
      </div>

      <div className="bottom-cta">
        <button className="btn btn-primary btn-block btn-lg" disabled={short > 0 || !shop.isOpen || out.length > 0} onClick={nav.openCheckout}>
          {!shop.isOpen ? 'Shop is closed' : out.length > 0 ? 'Take out what is sold out first' : 'Go to checkout'}
          <span>{ksh(sub + shop.deliveryFee)}</span>
        </button>
      </div>
    </div>
  )
}
