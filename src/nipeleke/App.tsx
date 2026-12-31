import { useState } from 'react'
import { Icon } from '../ui/Icon'
import Driver from './Driver'
import Passenger from './Passenger'

type Role = 'passenger' | 'driver'
const ROLE_KEY = 'nipeleke-role'

/** Everything in Nipeleke is made up for now, so the whole app says so, on every screen. */
export default function App() {
  return (
    <div className="is-demo np-demo">
      <div className="demo-bar" role="status">
        <span>
          <b>DEMO</b> Made-up drivers. No real ride will come.
        </span>
      </div>
      <Screens />
    </div>
  )
}

function Screens() {
  const [role, setRole] = useState<Role | null>(() => {
    try {
      return localStorage.getItem(ROLE_KEY) as Role | null
    } catch {
      return null
    }
  })
  const choose = (r: Role | null) => {
    try {
      if (r) localStorage.setItem(ROLE_KEY, r)
      else localStorage.removeItem(ROLE_KEY)
    } catch {
      /* ignore */
    }
    setRole(r)
    window.scrollTo(0, 0)
  }

  if (role === 'passenger') return <Passenger onExit={() => choose(null)} onDrive={() => choose('driver')} />
  if (role === 'driver') return <Driver onExit={() => choose(null)} />

  return (
    <main className="welcome np-welcome">
      <div className="welcome-art">
        <RoadScene />
      </div>
      <div className="welcome-body">
        <div className="brand">
          <span className="brand-mark np-mark">N</span>
          <span className="brand-name">
            Jirani <b>Nipeleke</b>
          </span>
        </div>
        <h1>Nipeleke. Get there, Eldoret.</h1>
        <p className="lead">Boda, tuk-tuk, car or van from drivers near you. You pay the driver, and they keep every shilling.</p>
        <div className="roles">
          <button className="role role-customer" onClick={() => choose('passenger')}>
            <span className="role-icon np-role-ride">
              <Icon name="navigation" size={24} />
            </span>
            <span className="grow">
              <b>I need a ride</b>
              <small>Set your pickup, pick a ride, see the fare first</small>
            </span>
            <Icon name="chevronRight" size={20} />
          </button>
          <button className="role role-rider" onClick={() => choose('driver')}>
            <span className="role-icon">
              <Icon name="bike" size={24} />
            </span>
            <span className="grow">
              <b>I drive</b>
              <small>Boda, tuk-tuk, car or van. One daily pass, no commission</small>
            </span>
            <Icon name="chevronRight" size={20} />
          </button>
        </div>
        <p className="fine">This is a demo to show how it will work. The map of Eldoret is real; the drivers, trips and payments are not.</p>
      </div>
    </main>
  )
}

/** Illustration: dusk over an Eldoret road with a boda, a tuk-tuk and a car. */
function RoadScene() {
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="np-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d2b4f" />
          <stop offset="0.6" stopColor="#f08a4b" />
          <stop offset="1" stopColor="#ffc56b" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#np-sky)" />
      <circle cx="300" cy="150" r="38" fill="#ffd27a" opacity=".9" />
      <circle cx="70" cy="40" r="1.6" fill="#fff" />
      <circle cx="140" cy="26" r="1.2" fill="#fff" />
      <circle cx="220" cy="48" r="1.4" fill="#fff" />
      <path d="M0 175 Q90 140 190 168 T400 150 V260 H0Z" fill="#2d5a3a" />
      <path d="M0 192 Q130 165 250 188 T400 182 V260 H0Z" fill="#1f4430" />
      {/* street lights */}
      <g stroke="#14201a" strokeWidth="3">
        <path d="M60 205V150h14" />
        <path d="M330 205V150h-14" />
      </g>
      <circle cx="76" cy="152" r="4" fill="#fff3c4" />
      <circle cx="314" cy="152" r="4" fill="#fff3c4" />
      {/* road */}
      <path d="M0 205 Q200 188 400 203 V260 H0Z" fill="#2b2f33" />
      <path d="M0 230 Q200 212 400 228" stroke="#ffc23d" strokeWidth="3" strokeDasharray="16 12" fill="none" />
      <text x="40" y="228" fontSize="30">🚗</text>
      <text x="160" y="222" fontSize="30">🛺</text>
      <text x="270" y="232" fontSize="30">🏍️</text>
    </svg>
  )
}
