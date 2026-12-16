import { useEffect, useState } from 'react'
import { dayKey } from '../pricing'
import { haversineKm } from '../geo'
import { DirectionsButton } from '../ui/Directions'
import { Icon } from '../ui/Icon'
import { CallLink, Sheet, Switch, useToast } from '../ui/kit'
import { useRoute } from '../ui/Map'
import { clock, ksh, roughEta, VEHICLE_ORDER, VEHICLES } from './data'
import type { Driver as DriverT } from './data'
import { TripMap } from './Maps'
import { activeRide, driverAt, legProgress, useNow, useRides, vehicleAt } from './store'
import type { DriverPass, Ride } from './store'

const ME_KEY = 'nipeleke-driver'

export default function Driver({ onExit }: { onExit: () => void }) {
  const store = useRides()
  const [me, setMe] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ME_KEY)
    } catch {
      return null
    }
  })
  const pick = (id: string | null) => {
    // Playing a driver: without today's pass they start offline.
    const dr = store.drivers.find((x) => x.id === id)
    if (dr && dr.online && !store.hasPass(dr.id)) store.toggleOnline(dr.id)
    try {
      if (id) localStorage.setItem(ME_KEY, id)
      else localStorage.removeItem(ME_KEY)
    } catch {
      /* ignore */
    }
    setMe(id)
    window.scrollTo(0, 0)
  }
  const driver = store.drivers.find((d) => d.id === me)
  if (!driver) return <PickDriver onPick={pick} onExit={onExit} />
  return <Dashboard d={driver} onSwitch={() => pick(null)} onExit={onExit} />
}

// ---------- choose which demo driver you are ----------

function PickDriver({ onPick, onExit }: { onPick: (id: string) => void; onExit: () => void }) {
  const { drivers } = useRides()
  return (
    <main className="np-page screen-anim">
      <header className="appbar">
        <button className="icon-btn" onClick={onExit} aria-label="Back">
          <Icon name="back" />
        </button>
        <div className="appbar-title">
          <h1>Drive with Nipeleke</h1>
          <p>Demo: pick a driver to play</p>
        </div>
      </header>
      <div className="np-explain">
        <b>One pass a day. No commission.</b>
        <span>Pay a small daily pass by M-Pesa, go online, and keep 100% of every fare. No trip all day? You get the pass back.</span>
        <div className="np-pass-prices">
          {VEHICLE_ORDER.map((t) => (
            <span key={t}>
              {VEHICLES[t].emoji} {VEHICLES[t].label} <b>{ksh(VEHICLES[t].pass)}</b>
            </span>
          ))}
        </div>
      </div>
      {VEHICLE_ORDER.map((t) => (
        <section key={t}>
          <h2 className="panel-h pad">
            {VEHICLES[t].emoji} {VEHICLES[t].label}
          </h2>
          <div className="np-driver-list">
            {drivers
              .filter((d) => d.type === t)
              .map((d) => (
                <button key={d.id} className="np-driver" onClick={() => onPick(d.id)}>
                  <span className="avatar np-avatar">{d.name[0]}</span>
                  <span className="grow">
                    <b>{d.name}</b>
                    <small>
                      {d.colour} {d.model} · <span className="plate">{d.plate}</span>
                    </small>
                  </span>
                  <span className={`np-online-tag ${d.online ? 'on' : ''}`}>{d.online ? 'Online' : 'Offline'}</span>
                </button>
              ))}
          </div>
        </section>
      ))}
      <p className="fine">Demo drivers with made-up names and plates. Their positions are real Eldoret roads.</p>
    </main>
  )
}

// ---------- dashboard ----------

function Dashboard({ d, onSwitch, onExit }: { d: DriverT; onSwitch: () => void; onExit: () => void }) {
  const store = useRides()
  const toast = useToast()
  const [passOpen, setPassOpen] = useState(false)
  const v = VEHICLES[d.type]
  const paid = store.hasPass(d.id)

  const offer = store.rides.find((r) => r.status === 'searching' && r.offerTo === d.id)
  const job = store.rides.find((r) => r.driverId === d.id && activeRide(r))
  const today = dayKey()
  const done = store.rides.filter((r) => r.driverId === d.id && r.status === 'completed')
  const doneToday = done.filter((r) => dayKey(r.times.completed ?? r.createdAt) === today)
  const earned = doneToday.reduce((s, r) => s + r.fare, 0)

  const toggle = () => {
    if (!paid && !d.online) return setPassOpen(true)
    store.toggleOnline(d.id)
    toast(d.online ? "You're offline" : "You're online. Trips will come to you", d.online ? 'power' : 'check')
  }

  return (
    <main className="np-page np-driver-app">
      <header className="np-dhead">
        <div className="row">
          <button className="icon-btn" onClick={onSwitch} aria-label="Switch driver">
            <Icon name="back" />
          </button>
          <span className="avatar np-avatar">{d.name[0]}</span>
          <div className="grow">
            <b>{d.name}</b>
            <small>
              {v.emoji} {d.model} · {d.plate}
            </small>
          </div>
          <div className="np-online">
            <small>{d.online ? 'Online' : 'Offline'}</small>
            <Switch on={d.online} onChange={toggle} label="Online" />
          </div>
        </div>
      </header>

      <div className="kpis">
        <div className="kpi kpi-main">
          <small>Today</small>
          <b>{ksh(earned)}</b>
        </div>
        <div className="kpi">
          <small>Trips</small>
          <b>{doneToday.length}</b>
        </div>
        <div className="kpi">
          <small>Rating</small>
          <b>★ {d.rating.toFixed(1)}</b>
        </div>
      </div>

      <button className={`pass-card ${paid ? 'active' : 'none'} np-pass-card`} onClick={() => setPassOpen(true)}>
        <span className="pass-ticket">
          <Icon name={paid ? 'check' : 'sparkle'} size={26} stroke={paid ? 2.5 : 2} />
        </span>
        <span className="grow">
          <b>{paid ? "Today's pass is active" : `Go online today · ${ksh(v.pass)}`}</b>
          <small>{paid ? (doneToday.length ? 'First trip done. Keep 100% of every fare' : 'No trip today = pass refunded at midnight') : 'One payment for the day. Keep every fare.'}</small>
        </span>
        <Icon name="chevronRight" />
      </button>

      {offer ? <Offer r={offer} d={d} /> : job ? <Job r={job} d={d} /> : <Idle d={d} paid={paid} onPass={() => setPassOpen(true)} />}

      <h2 className="panel-h pad">Recent trips</h2>
      {done.length ? (
        <div className="np-trips pad">
          {done.slice(0, 6).map((r) => (
            <div key={r.id} className="np-trip-row">
              <span className="np-place-icon">{r.pay === 'mpesa' ? '📲' : '💵'}</span>
              <span className="grow">
                <b>{r.dropoff.label}</b>
                <small>
                  {r.passenger} · {clock(r.times.completed)} · {r.km.toFixed(1)} km{r.rating ? ` · ${'★'.repeat(r.rating)}` : ''}
                </small>
              </span>
              <b>{ksh(r.fare)}</b>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint-line">Finished trips and what you earned show here.</p>
      )}

      <div className="sheet-actions pad np-foot">
        <button className="btn btn-soft" onClick={onSwitch}>
          Switch driver
        </button>
        <button className="btn btn-soft" onClick={onExit}>
          Switch role
        </button>
      </div>
      <p className="fine">Map © OpenStreetMap contributors · Demo drivers, real roads</p>

      <PassSheet d={d} open={passOpen} onClose={() => setPassOpen(false)} />
    </main>
  )
}

/** Map card that grows to most of the screen when tapped "Bigger map". */
function useBig() {
  const [big, setBig] = useState(false)
  const toggle = (
    <button className="np-expand" onClick={() => setBig((b) => !b)} aria-pressed={big}>
      <Icon name={big ? 'close' : 'map'} size={15} /> {big ? 'Smaller' : 'Bigger map'}
    </button>
  )
  return { cls: `np-dmap ${big ? 'big' : ''}`, toggle }
}

// ---------- waiting for trips ----------

function Idle({ d, paid, onPass }: { d: DriverT; paid: boolean; onPass: () => void }) {
  const store = useRides()
  const now = useNow(1000)
  const pos = driverAt(d, store.rides, now)
  const { cls, toggle } = useBig()
  return (
    <section className="np-dcard">
      {toggle}
      <TripMap className={cls} pickup={pos} idle car={{ pos: [pos.lng, pos.lat], emoji: VEHICLES[d.type].emoji, label: `You · ${d.plate}` }} fitKey={String(Math.floor(now / 15000))} pad={{ top: 20, bottom: 20 }} />
      <div className="np-dcard-body">
        {d.online ? (
          <>
            <div className="np-waiting">
              <span className="live-dot" />
              <b>Waiting for trips near you</b>
            </div>
            <p className="hint-text">Passengers who pick a {VEHICLES[d.type].label.toLowerCase()} near you are offered to you first.</p>
            <button className="btn btn-sun btn-block" onClick={() => store.demoRequestFor(d.id)}>
              <Icon name="sparkle" size={18} /> Demo: send me a trip request
            </button>
          </>
        ) : (
          <>
            <b>You're offline</b>
            <p className="hint-text">{paid ? 'Switch on to start getting trips.' : `Buy today's pass (${ksh(VEHICLES[d.type].pass)}) to go online.`}</p>
            {!paid && (
              <button className="btn btn-primary btn-block" onClick={onPass}>
                Get today's pass
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

// ---------- a trip offer ----------

function Offer({ r, d }: { r: Ride; d: DriverT }) {
  const store = useRides()
  const toast = useToast()
  const now = useNow(1000)
  const at = driverAt(d, store.rides, now)
  const toPickKm = haversineKm(at, r.pickup) * 1.35
  const { cls, toggle } = useBig()
  return (
    <section className="np-dcard np-offer">
      {toggle}
      <TripMap className={cls} pickup={r.pickup} dropoff={r.dropoff} car={{ pos: [at.lng, at.lat], emoji: VEHICLES[d.type].emoji, label: 'You' }} fitKey={r.id} focus={[[at.lng, at.lat], [r.pickup.lng, r.pickup.lat], [r.dropoff.lng, r.dropoff.lat]]} pad={{ top: 20, bottom: 20 }} />
      <div className="np-dcard-body">
        <div className="row">
          <span className="new-pill">New trip</span>
          <b className="np-offer-fare">{ksh(r.fare)}</b>
        </div>
        <p className="np-offer-meta">
          {roughEta(toPickKm / 1.35)} min to pickup · {r.km.toFixed(1)} km trip · {r.pay === 'mpesa' ? 'M-Pesa' : 'Cash'}
        </p>
        <div className="np-tripline">
          <div>
            <span className="np-dot from" /> {r.pickup.label}
          </div>
          <div>
            <span className="np-dot to" /> {r.dropoff.label}
          </div>
        </div>
        <div className="sheet-actions">
          <button
            className="btn btn-soft"
            onClick={() => {
              store.decline(r.id, d.id)
              toast('Declined. Offered to the next driver', 'close')
            }}
          >
            Decline
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              store.accept(r.id, d.id)
              toast(`Accepted. Head to ${r.passenger}`, 'check')
            }}
          >
            Accept
          </button>
        </div>
      </div>
    </section>
  )
}

// ---------- the current trip ----------

function Job({ r, d }: { r: Ride; d: DriverT }) {
  const store = useRides()
  const toast = useToast()
  const now = useNow(1000)
  const approach = useRoute(r.driverStart ?? r.pickup, r.pickup)
  const trip = useRoute(r.pickup, r.dropoff)
  const [code, setCode] = useState('')
  const [bad, setBad] = useState(false)
  const v = VEHICLES[d.type]
  const t = legProgress(r, now)
  const pos = r.status === 'accepted' ? vehicleAt(approach?.coords, t) : r.status === 'on_trip' ? vehicleAt(trip?.coords, t) : ([r.pickup.lng, r.pickup.lat] as [number, number])

  useEffect(() => setCode(''), [r.status])

  const tryPin = (c: string) => {
    setCode(c)
    setBad(false)
    if (c.length < 4) return
    if (c === r.pin) {
      store.start(r.id)
      toast('PIN correct. Trip started', 'check')
    } else setBad(true)
  }

  const end = () => {
    store.finish(r.id)
    toast(r.pay === 'mpesa' ? `Check your M-Pesa: ${ksh(r.fare)} from ${r.passenger}` : `Collect ${ksh(r.fare)} cash from ${r.passenger}`, 'wallet')
  }

  const step = r.status === 'accepted' ? 0 : r.status === 'arrived' ? 1 : 2
  const { cls, toggle } = useBig()

  return (
    <section className="np-dcard np-job">
      {toggle}
      <TripMap
        className={cls}
        pickup={r.pickup}
        dropoff={r.dropoff}
        trip={trip?.coords}
        approach={r.status === 'accepted' ? approach?.coords : undefined}
        car={pos ? { pos, emoji: v.emoji, label: 'You' } : null}
        fitKey={`${r.status}:${approach?.coords.length ?? 0}:${trip?.coords.length ?? 0}`}
        focus={r.status === 'accepted' && approach ? approach.coords : undefined}
        pad={{ top: 20, bottom: 20 }}
      />
      <div className="np-dcard-body">
        <div className="np-steps">
          {['To pickup', 'PIN', 'To drop-off'].map((s, i) => (
            <span key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
              {s}
            </span>
          ))}
        </div>
        <div className="row np-rider">
          <span className="avatar np-avatar">{r.passenger[0]}</span>
          <div className="grow">
            <b>{r.passenger}</b>
            <small>
              {ksh(r.fare)} · {r.pay === 'mpesa' ? 'M-Pesa' : 'Cash'} · {r.km.toFixed(1)} km
            </small>
          </div>
          {r.passengerPhone && <CallLink phone={r.passengerPhone} variant="round" label={`Call ${r.passenger}`} />}
        </div>

        {r.status === 'accepted' && (
          <>
            <p className="np-where-line">
              <span className="np-dot from" /> Pickup: <b>{r.pickup.label}</b>
            </p>
            <div className="sheet-actions">
              <DirectionsButton to={r.pickup} from={{ lat: d.lat, lng: d.lng }} toLabel={r.pickup.label}>
                <Icon name="navigation" size={18} /> Directions
              </DirectionsButton>
              <button className="btn btn-primary" onClick={() => store.arrive(r.id)}>
                I've arrived
              </button>
            </div>
          </>
        )}

        {r.status === 'arrived' && (
          <label className="np-pin-entry">
            <span>Ask {r.passenger} for their 4-digit trip PIN</span>
            <input value={code} onChange={(e) => tryPin(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="• • • •" aria-invalid={bad} autoComplete="one-time-code" />
            {bad && <small className="error">That PIN is wrong. Check with the passenger.</small>}
            <small className="muted">Demo: the PIN is {r.pin}</small>
          </label>
        )}

        {r.status === 'on_trip' && (
          <>
            <p className="np-where-line">
              <span className="np-dot to" /> Drop-off: <b>{r.dropoff.label}</b>
            </p>
            <div className="sheet-actions">
              <DirectionsButton to={r.dropoff} from={r.pickup} toLabel={r.dropoff.label}>
                <Icon name="navigation" size={18} /> Directions
              </DirectionsButton>
              <button className="btn btn-dark" onClick={end}>
                End trip
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

// ---------- daily pass ----------

type Step = 'info' | 'stk' | 'done'

function PassSheet({ d, open, onClose }: { d: DriverT; open: boolean; onClose: () => void }) {
  const store = useRides()
  const toast = useToast()
  const price = VEHICLES[d.type].pass
  const today = store.passes.find((p) => p.driverId === d.id && p.date === dayKey())
  const [step, setStep] = useState<Step>('info')
  const [paid, setPaid] = useState<DriverPass | null>(null)

  useEffect(() => {
    if (open) setStep('info')
  }, [open])

  useEffect(() => {
    if (step !== 'stk') return
    const t = setTimeout(() => {
      setPaid(store.buyPass(d.id))
      setStep('done')
      toast("Pass active. You're online", 'check')
    }, 2200)
    return () => clearTimeout(t)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet open={open} onClose={onClose} title={step === 'done' ? "You're online!" : 'Nipeleke daily pass'}>
      {step === 'stk' && (
        <div className="stk">
          <div className="stk-phone">
            <Icon name="phone" size={34} />
          </div>
          <h3>Check your phone</h3>
          <p>
            Enter your M-Pesa PIN to pay <b>{ksh(price)}</b> to Nipeleke from {d.phone}.
          </p>
          <span className="spinner" style={{ borderColor: 'var(--line)', borderTopColor: 'var(--mpesa)' }} />
          <small>Demo: this confirms automatically</small>
        </div>
      )}
      {step === 'done' && paid && (
        <div className="stk">
          <div className="done-badge">
            <Icon name="check" size={30} stroke={3} />
          </div>
          <h3>Pass active for today</h3>
          <p>
            M-Pesa ref <b>{paid.ref}</b> · {ksh(paid.price)} · {clock(paid.paidAt)}. Passengers near you can now request you.
          </p>
          <button className="btn btn-primary btn-block" onClick={onClose}>
            Start getting trips
          </button>
        </div>
      )}
      {step === 'info' && (
        <>
          <div className="pass-hero">
            <small>{today ? 'Active today' : `Drive your ${VEHICLES[d.type].label.toLowerCase()} all day for`}</small>
            <div className="pass-price">
              {ksh(price)} <span>/ day</span>
            </div>
            <small>No commission. You keep 100% of every fare.</small>
          </div>
          <ul className="perks">
            <li>
              <span>
                <Icon name="navigation" size={18} />
              </span>
              <div>
                <b>Trips from passengers near you</b>
                <small>The closest free driver gets the request first</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="wallet" size={18} />
              </span>
              <div>
                <b>Passengers pay you directly</b>
                <small>M-Pesa to your number or cash. Nipeleke never holds your money</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="shield" size={18} />
              </span>
              <div>
                <b>Trip PIN for safety</b>
                <small>You start a trip only with the passenger's PIN</small>
              </div>
            </li>
          </ul>
          <div className="guarantee">
            <Icon name="shield" size={26} />
            <span>
              <b>Trip guarantee:</b> no trip all day? We refund the {ksh(price)} to your M-Pesa.
            </span>
          </div>
          {!today ? (
            <button className="btn btn-primary btn-block btn-lg" onClick={() => setStep('stk')}>
              Pay with M-Pesa
              <span>{ksh(price)}</span>
            </button>
          ) : (
            <p className="hint-text">
              Paid {clock(today.paidAt)} · M-Pesa ref {today.ref}
            </p>
          )}
          <p className="hint-text np-pass-table">
            Pass prices: {VEHICLE_ORDER.map((t) => `${VEHICLES[t].label} ${ksh(VEHICLES[t].pass)}`).join(' · ')}
          </p>
        </>
      )}
    </Sheet>
  )
}
