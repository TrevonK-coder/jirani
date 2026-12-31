import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Role } from './types'
import { Icon } from './ui/Icon'
import type { IconName } from './ui/Icon'
import CustomerApp from './screens/customer/CustomerApp'
import ShopApp from './screens/shop/ShopApp'
import RiderApp from './screens/rider/RiderApp'
import { useMode } from './mode'
import { openLayer } from './ui/nav'
import { OfflineBar, SignInRow } from './ui/SignIn'
import { useStore } from './store'

const ROLES: { id: Role; icon: IconName; title: string; text: string }[] = [
  { id: 'customer', icon: 'box', title: 'Order to my door', text: 'Mboga, gas, unga and more from shops near you' },
  { id: 'shop', icon: 'store', title: 'I run a shop', text: 'Get orders and send your own rider' },
  { id: 'rider', icon: 'bike', title: "I'm a boda rider", text: 'Deliver for the shop you ride for' },
]

export default function App() {
  const { mode } = useMode()
  // The key starts the app from its welcome screen when switching between real and demo.
  return mode === 'demo' ? (
    <div className="is-demo">
      <DemoBar />
      <Main key="demo" roleKey="jirani-demo-role" />
    </div>
  ) : (
    <Main key="real" roleKey="jirani-role" />
  )
}

/** Always on screen in the demo, so nobody mistakes made-up shops for real ones. */
function DemoBar() {
  const { leaveDemo } = useMode()
  return (
    <div className="demo-bar" role="status">
      <span>
        <b>DEMO</b> Made-up shops. Nothing here is real.
      </span>
      <button onClick={leaveDemo}>Leave demo</button>
    </div>
  )
}

function Main({ roleKey }: { roleKey: string }) {
  const { mode, enterDemo } = useMode()
  const [role, setRole] = useState<Role | null>(() => {
    try {
      return localStorage.getItem(roleKey) as Role | null
    } catch {
      return null
    }
  })

  const choose = (r: Role | null) => {
    try {
      if (r) localStorage.setItem(roleKey, r)
      else localStorage.removeItem(roleKey)
    } catch {
      /* ignore */
    }
    setRole(r)
    window.scrollTo(0, 0)
  }

  if (role === 'customer')
    return (
      <Side key="customer" onExit={() => choose(null)}>
        <CustomerApp onExit={() => choose(null)} onOpenShop={() => choose('shop')} />
      </Side>
    )
  if (role === 'shop')
    return (
      <Side key="shop" onExit={() => choose(null)}>
        <ShopApp onExit={() => choose(null)} />
      </Side>
    )
  if (role === 'rider')
    return (
      <Side key="rider" onExit={() => choose(null)}>
        <RiderApp onExit={() => choose(null)} />
      </Side>
    )

  return (
    <main className="welcome">
      <div className="welcome-art">
        <EstateScene />
      </div>
      <div className="welcome-body">
        <div className="brand">
          <span className="brand-mark">J</span>
          <span className="brand-name">Jirani</span>
        </div>
        <h1>Your neighbourhood shops, at your gate.</h1>
        <p className="lead">Order from the mama mboga, duka and hardware you already know. Their own rider brings it.</p>

        <div className="roles">
          {ROLES.map((r) => (
            <button key={r.id} className={`role role-${r.id}`} onClick={() => choose(r.id)}>
              <span className="role-icon">
                <Icon name={r.icon} size={24} />
              </span>
              <span className="grow">
                <b>{r.title}</b>
                <small>{r.text}</small>
              </span>
              <Icon name="chevronRight" size={20} />
            </button>
          ))}
        </div>
        {mode === 'real' ? (
          <div className="menu welcome-signin">
            <SignInRow />
            <button onClick={enterDemo}>
              <Icon name="sparkle" />
              <span className="grow">
                Demo
                <small>Made-up shops, to show others how it looks</small>
              </span>
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
        ) : (
          <p className="fine">Demo with made-up shops, riders and M-Pesa. It stays on this phone.</p>
        )}
      </div>
    </main>
  )
}

/** One side of the app: the phone's back button returns to the welcome screen. */
function Side({ children, onExit }: { children: ReactNode; onExit: () => void }) {
  const store = useStore()
  const exit = useRef(onExit)
  exit.current = onExit
  // Before the screens inside add theirs, so this is the last thing "back" closes.
  useLayoutEffect(() => openLayer(() => exit.current()), [])
  // With nothing loaded yet the screens say "No connection" themselves.
  const stale = store.offline && store.status === 'ready' && store.accountReady
  return (
    <div className={stale ? 'has-bar' : undefined}>
      {stale && <OfflineBar />}
      {children}
    </div>
  )
}

/** Illustration: an estate road at golden hour with a mama mboga stall, homes and a boda on its way. */
function EstateScene() {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd58a" />
          <stop offset="1" stopColor="#ffe9c4" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#sky)" />
      <circle cx="320" cy="70" r="34" fill="#ffb347" opacity=".85" />
      {/* hills */}
      <path d="M0 170 Q80 120 170 160 T400 140 V260 H0Z" fill="#7fbf6a" />
      <path d="M0 190 Q120 150 230 185 T400 175 V260 H0Z" fill="#5aa457" />
      {/* homes */}
      <g>
        <rect x="236" y="138" width="56" height="40" rx="3" fill="#fff6e6" />
        <path d="M230 140 264 114 298 140Z" fill="#c2552d" />
        <rect x="258" y="154" width="12" height="24" rx="2" fill="#2f6fb5" />
        <rect x="304" y="148" width="46" height="32" rx="3" fill="#fef0d8" />
        <path d="M299 150 327 128 355 150Z" fill="#a8431f" />
        <rect x="314" y="158" width="10" height="10" fill="#7cc0e8" />
      </g>
      {/* trees */}
      <circle cx="368" cy="150" r="20" fill="#2f7d3f" />
      <rect x="365" y="160" width="6" height="26" fill="#6b4423" />
      <circle cx="30" cy="160" r="22" fill="#2f7d3f" />
      <rect x="27" y="170" width="6" height="22" fill="#6b4423" />
      {/* road */}
      <path d="M0 214 Q200 190 400 210 V260 H0Z" fill="#c7a77a" />
      <path d="M0 232 Q200 210 400 230" stroke="#e6d3b1" strokeWidth="3" strokeDasharray="14 12" fill="none" />
      {/* mama mboga stall */}
      <g>
        <rect x="58" y="150" width="92" height="44" rx="4" fill="#8a5a2b" />
        <path d="M50 152 104 124 158 152Z" fill="#0f7b4a" />
        <path d="M50 152h108" stroke="#0a5a36" strokeWidth="4" />
        <rect x="64" y="162" width="80" height="12" rx="6" fill="#6b4423" />
        <text x="72" y="174" fontSize="14">🍅🥬🧅🥑</text>
        <circle cx="146" cy="182" r="7" fill="#ffd166" />
      </g>
      {/* boda */}
      <g transform="translate(190 196)">
        <circle cx="0" cy="18" r="11" fill="#1b1f1d" />
        <circle cx="0" cy="18" r="5" fill="#9aa39e" />
        <circle cx="52" cy="18" r="11" fill="#1b1f1d" />
        <circle cx="52" cy="18" r="5" fill="#9aa39e" />
        <path d="M0 18 L18 4 H40 L52 18" stroke="#c2552d" strokeWidth="6" fill="none" strokeLinecap="round" />
        <rect x="6" y="-8" width="22" height="16" rx="3" fill="#0f7b4a" />
        <path d="M26 -2 L36 -22 L44 -6Z" fill="#f2c14e" />
        <circle cx="37" cy="-28" r="7" fill="#f2c14e" />
        <path d="M44 -6 L52 4" stroke="#1b1f1d" strokeWidth="4" strokeLinecap="round" />
        <path d="M-26 6h16M-34 14h18" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      </g>
    </svg>
  )
}
