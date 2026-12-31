import { useEffect, useState } from 'react'
import { isActive, itemCount, ksh, subtotal, useStore } from '../../store'
import { Icon } from '../../ui/Icon'
import type { IconName } from '../../ui/Icon'
import { useStackNav } from '../../ui/nav'
import Home from './Home'
import ShopPage from './ShopPage'
import BasketPage from './BasketPage'
import Checkout from './Checkout'
import Tracking from './Tracking'
import Orders from './Orders'
import Search from './Search'
import Account from './Account'

export type Tab = 'home' | 'search' | 'orders' | 'account'
export type Screen =
  | { name: 'tab' }
  | { name: 'shop'; shopId: string }
  | { name: 'basket' }
  | { name: 'checkout' }
  | { name: 'track'; orderId: string }

export interface CustomerNav {
  openShop: (shopId: string) => void
  openBasket: () => void
  openCheckout: () => void
  openOrder: (orderId: string) => void
  afterOrder: (orderId: string) => void
  back: () => void
  setTab: (t: Tab) => void
  exit: () => void
  /** Straight to the shop side, for someone who wants to sell. */
  openMyShop: () => void
}

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'search', label: 'Search', icon: 'search' },
  { id: 'orders', label: 'Orders', icon: 'receipt' },
  { id: 'account', label: 'Account', icon: 'user' },
]

export default function CustomerApp({ onExit, onOpenShop }: { onExit: () => void; onOpenShop: () => void }) {
  const store = useStore()
  const { screen, push, back, reset } = useStackNav<Screen>({ name: 'tab' })
  const [tab, setTabState] = useState<Tab>('home')

  const setTab = (t: Tab) => {
    setTabState(t)
    reset({ name: 'tab' })
  }

  const nav: CustomerNav = {
    openShop: (shopId) => push({ name: 'shop', shopId }),
    openBasket: () => push({ name: 'basket' }),
    openCheckout: () => push({ name: 'checkout' }),
    openOrder: (orderId) => push({ name: 'track', orderId }),
    afterOrder: (orderId) => {
      setTabState('orders')
      reset({ name: 'tab' }, { name: 'track', orderId })
    },
    back,
    setTab,
    exit: onExit,
    openMyShop: onOpenShop,
  }

  const active = store.myOrders.filter(isActive)
  const lines = store.basketLines()
  const basketShop = store.shops.find((s) => s.id === store.basket.shopId)

  // Floating basket bar: on home, search and shop pages
  const showBasketBar = lines.length > 0 && (screen.name === 'tab' ? tab === 'home' || tab === 'search' : screen.name === 'shop')

  let body
  if (screen.name === 'shop') body = <ShopPage shopId={screen.shopId} nav={nav} />
  else if (screen.name === 'basket') body = <BasketPage nav={nav} />
  else if (screen.name === 'checkout') body = <Checkout nav={nav} />
  else if (screen.name === 'track') body = <Tracking orderId={screen.orderId} nav={nav} />
  else if (tab === 'home') body = <Home nav={nav} />
  else if (tab === 'search') body = <Search nav={nav} />
  else if (tab === 'orders') body = <Orders nav={nav} />
  else body = <Account nav={nav} />

  // Restore scroll to top when switching tabs
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <div className={`customer ${screen.name === 'tab' ? 'has-tabs' : ''} ${showBasketBar ? 'has-basket' : ''}`}>
      <div className="screen-anim" key={screen.name === 'tab' ? tab : JSON.stringify(screen)}>
        {body}
      </div>

      {showBasketBar && basketShop && (
        <button className="basket-bar" onClick={nav.openBasket}>
          <span className="basket-count">{itemCount(lines)}</span>
          <span className="basket-text">
            View basket
            <small>{basketShop.name}</small>
          </span>
          <b>{ksh(subtotal(lines))}</b>
        </button>
      )}

      {screen.name === 'tab' && (
        <nav className="tabbar" aria-label="Main">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
              <span className="tab-icon">
                <Icon name={t.icon} />
                {t.id === 'orders' && active.length > 0 && <i className="dot" />}
              </span>
              {t.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
