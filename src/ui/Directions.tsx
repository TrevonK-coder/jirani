// "Directions" button that lets the rider or driver choose Google Maps or Apple Maps.
import { useState } from 'react'
import type { ReactNode } from 'react'
import { appleDirections, applePlace, googleDirections, googlePlace } from '../geo'
import type { LatLng } from '../geo'
import { Icon } from './Icon'
import { Sheet } from './kit'
import './directions.css'

const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)

interface Props {
  to: LatLng
  /** Where the trip starts (directions mode). Leave out to start from the phone's location. */
  from?: LatLng
  /** Name of the place, shown in the sheet and used for Apple Maps pins. */
  toLabel: string
  /** 'directions' = turn-by-turn; 'place' = just show the spot. */
  mode?: 'directions' | 'place'
  className?: string
  children: ReactNode
  ariaLabel?: string
}

export function DirectionsButton({ to, from, toLabel, mode = 'directions', className = 'btn btn-soft', children, ariaLabel }: Props) {
  const [open, setOpen] = useState(false)
  const google = mode === 'place' ? googlePlace(to) : googleDirections(to, from)
  const apple = mode === 'place' ? applePlace(to, toLabel) : appleDirections(to, from)
  const apps = [
    { id: 'google', name: 'Google Maps', href: google, logo: <GoogleLogo /> },
    { id: 'apple', name: 'Apple Maps', href: apple, logo: <AppleLogo /> },
  ]
  if (isApple()) apps.reverse()
  return (
    <>
      <button className={className} onClick={() => setOpen(true)} aria-label={ariaLabel}>
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={mode === 'place' ? 'Open in maps' : 'Directions'}>
        <p className="sheet-text">
          {mode === 'place' ? 'Show' : 'Turn-by-turn to'} <b>{toLabel}</b> in:
        </p>
        <div className="maps-apps">
          {apps.map((a) => (
            <a key={a.id} className="maps-app" href={a.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
              <span className="maps-app-logo">{a.logo}</span>
              <span className="grow">
                <b>{a.name}</b>
                <small>{a.id === 'apple' ? 'Best on iPhone' : 'Android and iPhone'}</small>
              </span>
              <Icon name="chevronRight" size={18} />
            </a>
          ))}
        </div>
      </Sheet>
    </>
  )
}

const GoogleLogo = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z" fill="#34a853" />
    <path d="M12 2a7 7 0 0 0-5.4 2.6l3.2 2.7A2.6 2.6 0 0 1 12 6.4z" fill="#1a73e8" />
    <path d="M5 9c0 1.3.4 2.8 1 4.2l4.1-4.4A2.6 2.6 0 0 1 9.8 7.3L6.6 4.6A7 7 0 0 0 5 9z" fill="#ea4335" />
    <path d="M12 2c1.9 0 3.7.8 5 2.1l-3.1 3.3A2.6 2.6 0 0 0 12 6.4z" fill="#4285f4" />
    <circle cx="12" cy="9" r="2.6" fill="#fff" />
    <path d="M17 4.1A7 7 0 0 1 19 9c0 1.6-.6 3.4-1.5 5.2l-5.5-5.6z" fill="#fbbc04" />
  </svg>
)

const AppleLogo = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#e9f3e6" />
    <path d="M3 15 15 3h3L3 18z" fill="#a9d79a" />
    <path d="M9 23 23 9v4L13 23z" fill="#f7d774" />
    <path d="M1 9h22" stroke="#fff" strokeWidth="2.2" />
    <path d="M12 6.5 16.5 17 12 14.8 7.5 17z" fill="#1d7cf2" />
  </svg>
)
