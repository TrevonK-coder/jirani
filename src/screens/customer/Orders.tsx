import type { ReactNode } from 'react'
import { isActive, itemCount, ksh, orderTotal, statusLabel, timeAgo, useStore } from '../../store'
import type { Order } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, Empty, useToast } from '../../ui/kit'
import { CATEGORIES } from '../../ui/visuals'
import { Waiting } from '../../ui/SignIn'
import type { CustomerNav } from './CustomerApp'

export default function Orders({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const active = store.myOrders.filter(isActive)
  const past = store.myOrders.filter((o) => !isActive(o))

  const reorder = (o: Order) => {
    store.clearBasket()
    let added = 0
    for (const l of o.lines) {
      const item = store.items.find((i) => i.id === l.itemId)
      if (item?.inStock) {
        store.setQty(o.shopId, l.itemId, l.qty)
        added++
      }
    }
    if (added < o.lines.length) toast(`${o.lines.length - added} item(s) are sold out today`, 'box')
    nav.openBasket()
  }

  if (!store.accountReady)
    return (
      <>
        <AppBar title="Orders" />
        <Waiting />
      </>
    )
  if (store.myOrders.length === 0)
    return (
      <>
        <AppBar title="Orders" />
        <Empty
          icon="receipt"
          title="No orders yet"
          text="When you order from a shop, you can follow it here."
          action={
            <button className="btn btn-primary" onClick={() => nav.setTab('home')}>
              Find a shop
            </button>
          }
        />
      </>
    )

  return (
    <div className="page">
      <AppBar title="Orders" />
      {active.length > 0 && (
        <>
          <h2 className="list-h">In progress</h2>
          <div className="order-list">
            {active.map((o) => (
              <OrderRow key={o.id} order={o} onOpen={() => nav.openOrder(o.id)} live />
            ))}
          </div>
        </>
      )}
      {past.length > 0 && (
        <>
          <h2 className="list-h">Past orders</h2>
          <div className="order-list">
            {past.map((o) => (
              <OrderRow
                key={o.id}
                order={o}
                onOpen={() => nav.openOrder(o.id)}
                action={
                  o.status === 'delivered' && (
                    <button
                      className="btn btn-soft btn-sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        reorder(o)
                      }}
                    >
                      <Icon name="refresh" size={16} /> Order again
                    </button>
                  )
                }
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function OrderRow({ order, onOpen, live, action }: { order: Order; onOpen: () => void; live?: boolean; action?: ReactNode }) {
  const store = useStore()
  const shop = store.shops.find((s) => s.id === order.shopId)
  const cat = shop ? CATEGORIES[shop.category] : null
  return (
    <div className={`order-row ${live ? 'live' : ''}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <span className="order-thumb" style={{ background: cat?.tint }}>
        {cat?.emoji}
      </span>
      <div className="grow">
        <b>{shop?.name}</b>
        <small>
          {itemCount(order.lines)} items · {ksh(orderTotal(order))} · {timeAgo(order.createdAt)}
        </small>
        <span className={`status status-${order.status}`}>
          {live && <i className="live-dot" />}
          {statusLabel[order.status]}
        </span>
      </div>
      {action ?? <Icon name="chevronRight" />}
    </div>
  )
}
