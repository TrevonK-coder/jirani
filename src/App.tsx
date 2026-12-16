import { useState } from 'react'
import type { Role } from './types'
import { useStore } from './store'
import CustomerApp from './screens/CustomerApp'
import ShopApp from './screens/ShopApp'
import RiderApp from './screens/RiderApp'

const ROLE_KEY = 'jirani-role'

export default function App() {
  const [role, setRole] = useState<Role | null>(() => localStorage.getItem(ROLE_KEY) as Role | null)
  const { resetDemo } = useStore()

  const choose = (r: Role | null) => {
    if (r) localStorage.setItem(ROLE_KEY, r)
    else localStorage.removeItem(ROLE_KEY)
    setRole(r)
  }

  if (!role) {
    return (
      <main className="welcome">
        <div className="logo">
          <span className="logo-mark">J</span>
          <h1>Jirani</h1>
        </div>
        <p className="tagline">Your neighbourhood shops, delivered by their own boda.</p>

        <div className="role-list">
          <button className="role-card" onClick={() => choose('customer')}>
            <span className="role-emoji">🛒</span>
            <span>
              <strong>I want to buy</strong>
              <small>Order from shops near you</small>
            </span>
          </button>
          <button className="role-card" onClick={() => choose('shop')}>
            <span className="role-emoji">🏪</span>
            <span>
              <strong>I have a shop</strong>
              <small>Mama mboga, hardware, duka</small>
            </span>
          </button>
          <button className="role-card" onClick={() => choose('rider')}>
            <span className="role-emoji">🏍️</span>
            <span>
              <strong>I'm a rider</strong>
              <small>Deliver for your shop</small>
            </span>
          </button>
        </div>

        <button className="link" onClick={resetDemo}>
          Reset demo data
        </button>
      </main>
    )
  }

  const back = () => choose(null)
  if (role === 'customer') return <CustomerApp onExit={back} />
  if (role === 'shop') return <ShopApp onExit={back} />
  return <RiderApp onExit={back} />
}
