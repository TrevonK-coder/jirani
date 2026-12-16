import { useEffect, useMemo, useState } from 'react'
import { ESTATES, haversineKm, nearEldoret, searchPlaces } from '../geo'
import type { LatLng } from '../geo'
import { Icon } from '../ui/Icon'
import { CallLink, Segmented, Sheet, useToast } from '../ui/kit'
import { locateMe, usePlace, useRoute } from '../ui/Map'
import { clock, fareFor, ksh, PLACES, roughEta, VEHICLE_ORDER, VEHICLES } from './data'
import type { Driver, VehicleType } from './data'
import { PickMap, TripMap } from './Maps'
import type { Nearby } from './Maps'
import { activeRide, driverAt, legProgress, minsLeft, nearestDriver, useNow, useRides, vehicleAt } from './store'
import type { Pay, Ride, Stop } from './store'

const START: LatLng = { lat: 0.517, lng: 35.277 } // near Main Stage, town
type Stage = 'home' | 'search' | 'choose'

const firstName = (n: string) => n.split(' ')[0]

export default function Passenger({ onExit, onDrive }: { onExit: () => void; onDrive: () => void }) {
  const rides = useRides()
  const [pickup, setPickup] = useState<LatLng>(START)
  const [dropoff, setDropoff] = useState<Stop | null>(null)
  const [stage, setStage] = useState<Stage>('home')
  const [menu, setMenu] = useState(false)
  const pickupLabel = usePlace(pickup)
  const pickupStop = useMemo<Stop>(() => ({ ...pickup, label: pickupLabel || 'Pin on the map' }), [pickup, pickupLabel])

  const mine = rides.rides.filter((r) => !r.demoForDriver)
  const current = mine.find((r) => activeRide(r) || (r.status === 'completed' && r.rating === undefined))
  const lastCancelled = mine[0]?.status === 'cancelled' && !mine[0].driverId && Date.now() - mine[0].createdAt < 60000 ? mine[0] : null

  if (current) return <RideView ride={current} />

  return (
    <div className="np-app">
      {stage === 'home' && (
        <Home
          pickup={pickup}
          setPickup={setPickup}
          pickupLabel={pickupLabel}
          onWhere={() => setStage('search')}
          onPlace={(s) => {
            setDropoff(s)
            setStage('choose')
          }}
          onMenu={() => setMenu(true)}
          notice={lastCancelled ? `No ${VEHICLES[lastCancelled.type].label.toLowerCase()} answered. Try again or pick another ride.` : ''}
        />
      )}
      {stage === 'search' && (
        <Search
          pickupLabel={pickupLabel}
          onBack={() => setStage('home')}
          onPick={(s) => {
            setDropoff(s)
            setStage('choose')
          }}
        />
      )}
      {stage === 'choose' && dropoff && <Choose
          pickup={pickupStop}
          dropoff={dropoff}
          onBack={() => setStage('home')}
          onRequested={() => {
            setStage('home')
            setDropoff(null)
          }}
        />}
      <Menu open={menu} onClose={() => setMenu(false)} onExit={onExit} onDrive={onDrive} />
    </div>
  )
}

// ---------- home: drag the map to set pickup ----------

function Home({
  pickup,
  setPickup,
  pickupLabel,
  onWhere,
  onPlace,
  onMenu,
  notice,
}: {
  pickup: LatLng
  setPickup: (p: LatLng) => void
  pickupLabel: string
  onWhere: () => void
  onPlace: (s: Stop) => void
  onMenu: () => void
  notice: string
}) {
  const { drivers, rides, profile } = useRides()
  const toast = useToast()
  const [locating, setLocating] = useState(false)
  const now = useNow(1000)

  const near = drivers.map((d) => ({ d, at: driverAt(d, rides, now) })).filter(({ d, at }) => d.online && haversineKm(at, pickup) < 4)
  const nearby: Nearby[] = near.map(({ d, at }) => ({
    id: d.id,
    lat: at.lat,
    lng: at.lng,
    emoji: VEHICLES[d.type].emoji,
    label: `${d.name} · ${VEHICLES[d.type].label} · ★ ${d.rating.toFixed(1)} · about ${roughEta(haversineKm(at, pickup))} min away`,
  }))
  const counts = VEHICLE_ORDER.map((t) => [t, near.filter(({ d }) => d.type === t).length] as const).filter(([, n]) => n > 0)

  const locate = async () => {
    setLocating(true)
    try {
      const p = await locateMe()
      if (nearEldoret(p)) setPickup(p)
      else toast('You look far from Eldoret. Drag the map to your pickup', 'pin')
    } catch {
      toast("Couldn't get your location. Drag the map instead", 'pin')
    } finally {
      setLocating(false)
    }
  }

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Habari ya asubuhi' : hour < 17 ? 'Habari ya mchana' : 'Habari ya jioni'

  return (
    <>
      <PickMap className="np-map" value={pickup} onChange={setPickup} nearby={nearby} offsetY={440} />
      <div className="np-top">
        <button className="np-fab" onClick={onMenu} aria-label="Menu">
          <Icon name="user" size={20} />
        </button>
        <div className="np-pill">
          <span className="np-dot from" />
          <span className="grow">
            <small>Pickup</small>
            <b>{pickupLabel || 'Finding the street…'}</b>
          </span>
        </div>
      </div>
      <button className="np-fab np-locate" onClick={locate} aria-label="Use my location" disabled={locating}>
        {locating ? <span className="spinner" /> : <Icon name="navigation" size={20} />}
      </button>

      <section className="np-panel np-home">
        <div className="sheet-grip" />
        <p className="np-hello">
          {hello}
          {profile.name ? `, ${firstName(profile.name)}` : ''}
        </p>
        {notice && <p className="np-notice">{notice}</p>}
        <button className="np-where" onClick={onWhere}>
          <Icon name="search" size={20} />
          <span className="grow">Where to?</span>
          <span className="np-now">
            <Icon name="clock" size={15} /> Now
          </span>
        </button>
        <div className="np-places">
          {PLACES.slice(0, 5).map((p) => (
            <button key={p.name} className="np-place" onClick={() => onPlace({ lat: p.lat, lng: p.lng, label: p.name })}>
              <span className="np-place-icon">{p.icon}</span>
              <span className="grow">
                <b>{p.name}</b>
                <small>{p.sub}</small>
              </span>
              <small className="np-km">{(haversineKm(pickup, p) * 1.3).toFixed(1)} km</small>
            </button>
          ))}
        </div>
        <p className="np-near">
          {counts.length ? (
            <>
              Near you now:{' '}
              {counts.map(([t, n], i) => (
                <span key={t}>
                  {i > 0 && ' · '}
                  {VEHICLES[t].emoji} {n} {n === 1 ? VEHICLES[t].label.toLowerCase() : `${VEHICLES[t].label.toLowerCase()}s`}
                </span>
              ))}
            </>
          ) : (
            'No drivers near this pin right now'
          )}
        </p>
      </section>
    </>
  )
}

// ---------- search a destination ----------

interface Hit {
  key: string
  name: string
  sub: string
  icon: string
  lat: number
  lng: number
}

function Search({ pickupLabel, onBack, onPick }: { pickupLabel: string; onBack: () => void; onPick: (s: Stop) => void }) {
  const [q, setQ] = useState('')
  const [remote, setRemote] = useState<Hit[]>([])
  const [busy, setBusy] = useState(false)

  const local = useMemo<Hit[]>(() => {
    const all: Hit[] = [
      ...PLACES.map((p) => ({ key: 'p' + p.name, name: p.name, sub: p.sub, icon: p.icon, lat: p.lat, lng: p.lng })),
      ...ESTATES.map((e) => ({ key: 'e' + e.name, name: e.name, sub: 'Estate, Eldoret', icon: '🏘️', lat: e.lat, lng: e.lng })),
    ]
    const t = q.trim().toLowerCase()
    return t ? all.filter((h) => h.name.toLowerCase().includes(t) || h.sub.toLowerCase().includes(t)) : all.slice(0, 10)
  }, [q])

  useEffect(() => {
    const t = q.trim()
    if (t.length < 3) {
      setRemote([])
      return
    }
    let live = true
    setBusy(true)
    const id = setTimeout(() => {
      searchPlaces(t).then((r) => {
        if (!live) return
        setRemote(r.map((x, i) => ({ key: `r${i}${x.lat}`, name: x.name, sub: x.sub, icon: '📍', lat: x.lat, lng: x.lng })))
        setBusy(false)
      })
    }, 400)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [q])

  const seen = new Set(local.map((h) => h.name.toLowerCase()))
  const more = remote.filter((h) => !seen.has(h.name.toLowerCase()))

  return (
    <div className="np-search screen-anim">
      <div className="np-search-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <div className="np-route-fields grow">
          <div className="np-field-row">
            <span className="np-dot from" />
            <span className="np-field-static">{pickupLabel || 'Pin on the map'}</span>
          </div>
          <div className="np-field-row">
            <span className="np-dot to" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Where to?" aria-label="Destination" enterKeyHint="search" />
            {q && (
              <button className="np-clear" onClick={() => setQ('')} aria-label="Clear">
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="np-results">
        {!q && <h3 className="np-results-h">Popular in Eldoret</h3>}
        {local.map((h) => (
          <HitRow key={h.key} h={h} onPick={onPick} />
        ))}
        {more.length > 0 && <h3 className="np-results-h">On the map</h3>}
        {more.map((h) => (
          <HitRow key={h.key} h={h} onPick={onPick} />
        ))}
        {busy && q.trim().length >= 3 && <p className="hint-line">Searching the map…</p>}
        {!busy && q.trim().length >= 3 && !local.length && !more.length && <p className="hint-line">No place called “{q.trim()}” near Eldoret. Try a street, estate or landmark.</p>}
        <p className="fine">Places © OpenStreetMap contributors</p>
      </div>
    </div>
  )
}

function HitRow({ h, onPick }: { h: Hit; onPick: (s: Stop) => void }) {
  return (
    <button className="np-place" onClick={() => onPick({ lat: h.lat, lng: h.lng, label: h.name })}>
      <span className="np-place-icon">{h.icon}</span>
      <span className="grow">
        <b>{h.name}</b>
        <small>{h.sub}</small>
      </span>
    </button>
  )
}

// ---------- choose a ride ----------

function Choose({ pickup, dropoff, onBack, onRequested }: { pickup: Stop; dropoff: Stop; onBack: () => void; onRequested: () => void }) {
  const store = useRides()
  const toast = useToast()
  const route = useRoute(pickup, dropoff)
  const [type, setType] = useState<VehicleType>('boda')
  const [pay, setPay] = useState<Pay>('mpesa')
  const [name, setName] = useState(store.profile.name)
  const [phone, setPhone] = useState(store.profile.phone)
  const needProfile = !store.profile.name || !store.profile.phone

  const km = route?.km ?? haversineKm(pickup, dropoff) * 1.35
  const mins = route?.mins ?? roughEta(km / 1.35)
  const options = VEHICLE_ORDER.map((t) => {
    const d = nearestDriver(store.drivers, t, pickup, [], store.rides)
    return { t, fare: fareFor(t, km), eta: d ? roughEta(haversineKm(driverAt(d, store.rides), pickup)) : null }
  })
  const chosen = options.find((o) => o.t === type)!
  const phoneOk = /^0[17]\d{8}$/.test(phone.replace(/\s/g, ''))
  const canGo = !!route && !!chosen.eta && (!needProfile || (name.trim().length > 1 && phoneOk))

  const go = () => {
    if (needProfile) store.saveProfile({ name: name.trim(), phone: phone.replace(/\s/g, '') })
    store.request({ type, pickup, dropoff, km: Math.round(km * 10) / 10, mins, fare: chosen.fare, pay })
    onRequested()
    toast(`Asking the nearest ${VEHICLES[type].label.toLowerCase()}…`, 'navigation')
  }

  const tooClose = route && route.km < 0.2

  return (
    <>
      <TripMap className="np-map" pickup={pickup} dropoff={dropoff} trip={route?.coords} fitKey={`${dropoff.lat},${dropoff.lng}:${route?.coords.length ?? 0}`} pad={{ top: 70, bottom: needProfile ? 560 : 470 }} />
      <div className="np-top">
        <button className="np-fab" onClick={onBack} aria-label="Back">
          <Icon name="back" size={20} />
        </button>
        <div className="np-pill">
          <span className="grow">
            <small>{pickup.label}</small>
            <b>
              <Icon name="chevronRight" size={14} /> {dropoff.label}
            </b>
          </span>
        </div>
      </div>

      <section className="np-panel np-choose">
        <div className="sheet-grip" />
        <p className="np-trip-meta">
          {route ? (
            <>
              <b>{route.km.toFixed(1)} km</b> by road · about <b>{route.mins} min</b>
              {!route.real && ' (straight-line estimate)'}
            </>
          ) : (
            'Finding the road route…'
          )}
        </p>
        {tooClose && <p className="np-notice">That's very close. Maybe walk?</p>}
        <div className="np-vehicles" role="radiogroup" aria-label="Ride type">
          {options.map((o) => {
            const v = VEHICLES[o.t]
            return (
              <button key={o.t} role="radio" aria-checked={type === o.t} className={`np-vehicle ${type === o.t ? 'on' : ''} ${o.eta ? '' : 'none'}`} onClick={() => setType(o.t)}>
                <span className="np-v-emoji">{v.emoji}</span>
                <span className="grow">
                  <b>
                    {v.label} <span className="np-seats">· {v.seats} {v.seats === 1 ? 'seat' : 'seats'}</span>
                  </b>
                  <small>{o.eta ? `${o.eta} min away` : 'None nearby'}</small>
                </span>
                <span className="np-fare">{route ? ksh(o.fare) : '…'}</span>
              </button>
            )
          })}
        </div>

        <Segmented
          value={pay}
          onChange={setPay}
          options={[
            { value: 'mpesa', label: <>M-Pesa to driver</> },
            { value: 'cash', label: <>Cash</> },
          ]}
        />

        {needProfile && (
          <div className="np-profile">
            <label className="field">
              <span>Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Achieng" autoComplete="given-name" />
            </label>
            <label className="field">
              <span>Phone (driver calls this)</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xx xxx xxx" inputMode="tel" autoComplete="tel" />
            </label>
          </div>
        )}

        <button className="btn btn-dark btn-block btn-lg np-request" disabled={!canGo} onClick={go}>
          Request {VEHICLES[type].label}
          <span>{route ? ksh(chosen.fare) : ''}</span>
        </button>
        <p className="np-fine">You pay the driver directly. They keep 100% of the fare.</p>
      </section>
    </>
  )
}

// ---------- the ride ----------

function RideView({ ride: r }: { ride: Ride }) {
  const store = useRides()
  const toast = useToast()
  const now = useNow(1000, r.status !== 'completed')
  const driver = store.drivers.find((d) => d.id === r.driverId)
  const offered = store.drivers.find((d) => d.id === r.offerTo)
  const approach = useRoute(r.driverStart ?? r.pickup, r.pickup)
  const trip = useRoute(r.pickup, r.dropoff)
  const v = VEHICLES[r.type]

  const t = legProgress(r, now)
  const pos =
    r.status === 'accepted' ? vehicleAt(approach?.coords, t) : r.status === 'on_trip' ? vehicleAt(trip?.coords, t) : r.status === 'arrived' ? ([r.pickup.lng, r.pickup.lat] as [number, number]) : null
  const nearby: Nearby[] =
    r.status === 'searching'
      ? store.drivers
          .filter((d) => d.online && d.type === r.type)
          .map((d) => ({ id: d.id, ...driverAt(d, store.rides, now), emoji: v.emoji, label: `${d.name} · ${v.label}` }))
          .filter((n) => haversineKm(n, r.pickup) < 5)
      : []

  const share = async () => {
    const text = `I'm on a Jirani Nipeleke ${v.label.toLowerCase()} to ${r.dropoff.label}. ${driver ? `${driver.name}, ${driver.colour} ${driver.model} ${driver.plate}.` : ''} Trip ${r.id}.`
    try {
      if (navigator.share) await navigator.share({ title: 'My trip', text })
      else {
        await navigator.clipboard.writeText(text)
        toast('Trip details copied', 'check')
      }
    } catch {
      /* closed */
    }
  }

  const panelPad = r.status === 'completed' ? 470 : r.status === 'searching' ? 300 : 360

  return (
    <div className="np-app">
      <TripMap
        className="np-map"
        pickup={r.pickup}
        dropoff={r.dropoff}
        trip={trip?.coords}
        approach={r.status === 'accepted' ? approach?.coords : undefined}
        car={pos ? { pos, emoji: v.emoji, label: driver ? `${driver.name} · ${driver.colour} ${driver.model} · ${driver.plate}` : v.label } : null}
        nearby={nearby}
        fitKey={`${r.status}:${approach?.coords.length ?? 0}:${trip?.coords.length ?? 0}`}
        focus={r.status === 'accepted' && approach ? approach.coords : undefined}
        pad={{ top: 70, bottom: panelPad }}
      />
      <div className="np-top">
        <div className="np-pill">
          <span className="np-dot to" />
          <span className="grow">
            <small>To</small>
            <b>{r.dropoff.label}</b>
          </span>
          <span className="np-pill-fare">{ksh(r.fare)}</span>
        </div>
      </div>

      <section className="np-panel np-ride" aria-live="polite">
        <div className="sheet-grip" />

        {r.status === 'searching' && (
          <>
            <div className="np-finding">
              <span className="np-radar">{v.emoji}</span>
              <div className="grow">
                <h2>Finding your {v.label.toLowerCase()}…</h2>
                <p className="muted">{offered ? `Asking ${offered.name}, ${roughEta(haversineKm(driverAt(offered, store.rides, now), r.pickup))} min away` : `No ${v.label.toLowerCase()} free nearby`}</p>
              </div>
            </div>
            <div className="np-bar">
              <span />
            </div>
            <TripLine r={r} />
            <button className="btn btn-soft btn-block" onClick={() => store.cancel(r.id)}>
              Cancel request
            </button>
          </>
        )}

        {(r.status === 'accepted' || r.status === 'arrived') && driver && (
          <>
            <div className="np-status">
              <h2>{r.status === 'accepted' ? `${driver.name} is on the way` : `${driver.name} is here`}</h2>
              <span className="np-eta">{r.status === 'accepted' ? `${minsLeft(r, now)} min` : 'Now'}</span>
            </div>
            <p className="muted np-sub">{r.status === 'accepted' ? `Meet at ${r.pickup.label}` : `Look for the ${driver.colour.toLowerCase()} ${driver.model} at your pin`}</p>
            <DriverCard d={driver} />
            <div className="np-pin">
              <span>
                <b>Your trip PIN</b>
                <small>Tell {driver.name} before you get on. No PIN, no trip.</small>
              </span>
              <span className="np-pin-code" aria-label={`PIN ${r.pin.split('').join(' ')}`}>
                {r.pin.split('').map((c, i) => (
                  <i key={i}>{c}</i>
                ))}
              </span>
            </div>
            <div className="np-actions">
              <CallLink phone={driver.phone} variant="round" label={`Call ${driver.name}`} />
              <a className="round-btn" href={`sms:${driver.phone}`} aria-label={`Text ${driver.name}`}>
                <Icon name="message" size={20} />
              </a>
              <button className="round-btn" onClick={share} aria-label="Share trip">
                <Icon name="users" size={20} />
              </button>
              <button className="btn btn-soft grow" onClick={() => store.cancel(r.id)}>
                Cancel ride
              </button>
            </div>
            {r.status === 'arrived' && (
              <button className="btn btn-sun btn-block np-demo" onClick={() => store.start(r.id)}>
                <Icon name="sparkle" size={18} /> Demo: {driver.name} enters your PIN
              </button>
            )}
          </>
        )}

        {r.status === 'on_trip' && driver && (
          <>
            <div className="np-status">
              <h2>On the way to {r.dropoff.label}</h2>
              <span className="np-eta">{minsLeft(r, now)} min</span>
            </div>
            <p className="muted np-sub">Arrive about {clock(now + minsLeft(r, now) * 60000)} · {r.km.toFixed(1)} km trip</p>
            <div className="np-progress">
              <span style={{ width: `${Math.round(t * 100)}%` }} />
            </div>
            <DriverCard d={driver} />
            <div className="np-actions">
              <button className="btn btn-soft grow" onClick={share}>
                <Icon name="users" size={18} /> Share trip
              </button>
              <a className="btn btn-danger grow" href="tel:999">
                <Icon name="shield" size={18} /> Emergency
              </a>
            </div>
          </>
        )}

        {r.status === 'completed' && driver && <Done r={r} d={driver} />}

        <p className="np-fine">Demo: time runs {8}× faster so you can watch a whole trip.</p>
      </section>
    </div>
  )
}

function TripLine({ r }: { r: Ride }) {
  return (
    <div className="np-tripline">
      <div>
        <span className="np-dot from" /> {r.pickup.label}
      </div>
      <div>
        <span className="np-dot to" /> {r.dropoff.label}
      </div>
      <small>
        {r.km.toFixed(1)} km · {ksh(r.fare)} · {r.pay === 'mpesa' ? 'M-Pesa to driver' : 'Cash'}
      </small>
    </div>
  )
}

function DriverCard({ d }: { d: Driver }) {
  const v = VEHICLES[d.type]
  return (
    <div className="np-driver">
      <span className="avatar np-avatar">{d.name[0]}</span>
      <span className="grow">
        <b>{d.name}</b>
        <small>
          ★ {d.rating.toFixed(1)} · {d.trips.toLocaleString('en-KE')} trips
        </small>
      </span>
      <span className="np-car-id">
        <span className="plate">{d.plate}</span>
        <small>
          {v.emoji} {d.colour} {d.model}
        </small>
      </span>
    </div>
  )
}

function Done({ r, d }: { r: Ride; d: Driver }) {
  const store = useRides()
  const toast = useToast()
  const [stars, setStars] = useState(0)
  const finish = (n: number) => {
    store.rate(r.id, n)
    if (n) toast(`Thanks! ${d.name} got your ${n}★`, 'heart')
  }
  return (
    <div className="np-done">
      <div className="done-badge">
        <Icon name="check" size={30} stroke={3} />
      </div>
      <h2>You've arrived</h2>
      <p className="muted">{r.dropoff.label}</p>
      <div className="np-pay">
        <span>
          {r.pay === 'mpesa' ? (
            <>
              Send by M-Pesa to <b>{d.phone}</b>
            </>
          ) : (
            <>Pay {d.name} in cash</>
          )}
        </span>
        <b className="np-pay-amt">{ksh(r.fare)}</b>
      </div>
      <p className="np-fine">{d.name} keeps all of it. Nipeleke takes no commission.</p>
      <p className="np-rate-q">How was your ride with {d.name}?</p>
      <div className="np-stars" role="radiogroup" aria-label="Rate your driver">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={stars === n} className={n <= stars ? 'on' : ''} onClick={() => setStars(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`}>
            ★
          </button>
        ))}
      </div>
      <button className="btn btn-dark btn-block btn-lg" onClick={() => finish(stars)}>
        {stars ? 'Rate and finish' : 'Done'}
      </button>
    </div>
  )
}

// ---------- menu ----------

function Menu({ open, onClose, onExit, onDrive }: { open: boolean; onClose: () => void; onExit: () => void; onDrive: () => void }) {
  const store = useRides()
  const toast = useToast()
  const [name, setName] = useState(store.profile.name)
  const [phone, setPhone] = useState(store.profile.phone)
  useEffect(() => {
    if (open) {
      setName(store.profile.name)
      setPhone(store.profile.phone)
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const trips = store.rides.filter((r) => !r.demoForDriver && r.status === 'completed').slice(0, 5)

  return (
    <Sheet open={open} onClose={onClose} title="Nipeleke">
      <div className="form">
        <label className="field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Achieng" />
        </label>
        <label className="field">
          <span>Phone</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xx xxx xxx" inputMode="tel" />
        </label>
        <button
          className="btn btn-primary btn-block"
          onClick={() => {
            store.saveProfile({ name: name.trim(), phone: phone.replace(/\s/g, '') })
            toast('Saved', 'check')
          }}
        >
          Save
        </button>
      </div>

      <h2 className="panel-h">Your trips</h2>
      {trips.length ? (
        <div className="np-trips">
          {trips.map((r) => (
            <div key={r.id} className="np-trip-row">
              <span className="np-place-icon">{VEHICLES[r.type].emoji}</span>
              <span className="grow">
                <b>{r.dropoff.label}</b>
                <small>
                  {new Date(r.createdAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })} · {clock(r.createdAt)} · {r.km.toFixed(1)} km
                </small>
              </span>
              <b>{ksh(r.fare)}</b>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint-text">No trips yet. Your finished rides show here.</p>
      )}

      <div className="np-menu-links">
        <button className="np-menu-link" onClick={onDrive}>
          <span className="np-place-icon">🏍️</span>
          <span className="grow">
            <b>Drive with Nipeleke</b>
            <small>One daily pass. Keep every shilling you earn.</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        <a className="np-menu-link" href="https://jirani.gladtobuild.tech/">
          <span className="np-place-icon">🥬</span>
          <span className="grow">
            <b>Shop on Jirani</b>
            <small>Mboga, gas and more from shops in your estate</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </a>
      </div>

      <div className="sheet-actions np-menu-foot">
        <button className="btn btn-soft" onClick={onExit}>
          Switch role
        </button>
        <button
          className="btn btn-soft"
          onClick={() => {
            store.reset()
            onClose()
            toast('Demo reset', 'refresh')
          }}
        >
          Reset demo
        </button>
      </div>
    </Sheet>
  )
}
