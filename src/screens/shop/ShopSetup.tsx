import { useCallback, useRef, useState } from 'react'
import { ESTATE_NAMES, estatePoint, nearEldoret, nearestEstate } from '../../geo'
import type { LatLng } from '../../geo'
import { useStore, validPhone } from '../../store'
import type { Shop, ShopCategory } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, Sheet, useToast } from '../../ui/kit'
import { locateMe, PinPicker } from '../../ui/Map'
import { CATEGORIES } from '../../ui/visuals'

/** Open a new shop: the few things customers and riders need. The rest can be changed later. */
export function OpenShopForm({ onDone, onBack }: { onDone: (shopId: string) => void; onBack: () => void }) {
  const store = useStore()
  const toast = useToast()
  const p = store.profile
  const [name, setName] = useState('')
  const [owner, setOwner] = useState(p.name)
  const [phone, setPhone] = useState(p.phone)
  const [category, setCategory] = useState<ShopCategory | null>(null)
  const [estate, setEstate] = useState(p.estate)
  const [pin, setPin] = useState<LatLng>(p.pin ?? estatePoint(p.estate))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const bad = {
    name: name.trim().length < 2 ? 'Give your shop a name' : '',
    owner: owner.trim().length < 2 ? 'Add your name' : '',
    category: category ? '' : 'Choose what you sell',
    phone: validPhone(phone) ? '' : 'Use a number like 0712 345 678',
  }
  const submit = async () => {
    setTried(true)
    setError('')
    if (busy || !category || bad.name || bad.owner || bad.phone) {
      if (!busy) setError('Fill in the parts marked in red')
      return
    }
    setBusy(true)
    try {
      const id = await store.openShop({ name: name.trim(), owner: owner.trim(), category, estate, phone: phone.replace(/\s/g, ''), pin })
      toast(`${name.trim()} is ready. Add what you sell`, 'store')
      onDone(id)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="page login">
      <AppBar title="Open your shop" onBack={onBack} />
      <div className="login-hero">
        <div className="login-icon">
          <Icon name="store" size={30} />
        </div>
        <h2>Sell to your whole estate</h2>
        <p>Set up once. Then add what you sell, open, and accept orders on this phone.</p>
      </div>
      <div className="form pad setup-form">
        <label className="field">
          <span>Shop name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mama Njoki's Duka" maxLength={60} />
          {tried && bad.name && <small className="error">{bad.name}</small>}
        </label>
        <div className="field">
          <span>What do you sell?</span>
          <div className="chips wrap">
            {(Object.keys(CATEGORIES) as ShopCategory[]).map((k) => (
              <button key={k} type="button" className={`chip ${category === k ? 'on' : ''}`} aria-pressed={category === k} onClick={() => setCategory(k)}>
                {CATEGORIES[k].emoji} {CATEGORIES[k].label}
              </button>
            ))}
          </div>
          {tried && bad.category && <small className="error">{bad.category}</small>}
        </div>
        <label className="field">
          <span>Your name</span>
          <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Customers see this" autoComplete="name" maxLength={60} />
          {tried && bad.owner && <small className="error">{bad.owner}</small>}
        </label>
        <label className="field">
          <span>Shop phone number (customers can call it)</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" autoComplete="tel" />
          {(tried || phone.length >= 10) && bad.phone && <small className="error">{bad.phone}</small>}
        </label>
        <div className="field">
          <span>Where is the shop? Drag the map so the pin sits on it</span>
          <ShopSpot
            pin={pin}
            estate={estate}
            onChange={(q, e) => {
              setPin(q)
              setEstate(e)
            }}
          />
        </div>
        <p className="hint-text">Free to open. Jirani takes 7% of the goods on each delivered order, nothing when you don't sell. Customers pay you directly.</p>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-block" onClick={submit} disabled={busy}>
          <Icon name="store" size={18} /> {busy ? 'Opening…' : 'Create my shop'}
        </button>
      </div>
    </div>
  )
}

/** The map with the pin on the shop, "My location" and the list of estates. */
function ShopSpot({ pin, estate, onChange }: { pin: LatLng; estate: string; onChange: (pin: LatLng, estate: string) => void }) {
  const [msg, setMsg] = useState('')
  const change = useRef(onChange)
  change.current = onChange
  const onPin = useCallback((q: LatLng) => change.current(q, nearestEstate(q).name), [])
  const locate = () => {
    setMsg('Finding you…')
    locateMe()
      .then((q) => {
        if (nearEldoret(q)) {
          onPin(q)
          setMsg('Found you. Drag the map if the pin is not on your shop.')
        } else setMsg("You're outside Eldoret. The pilot covers Eldoret estates for now, so drag the map to your shop there.")
      })
      .catch(() => setMsg("Couldn't get your location. Drag the map to your shop instead."))
  }
  return (
    <>
      <div className="picker-wrap">
        <PinPicker value={pin} onChange={onPin} />
        <button type="button" className="locate-btn" onClick={locate} aria-label="Use my current location">
          <Icon name="navigation" size={18} /> My location
        </button>
      </div>
      {msg && <small className="hint-text">{msg}</small>}
      <div className="chips scroll">
        {ESTATE_NAMES.map((e) => (
          <button key={e} type="button" className={`chip ${estate === e ? 'on' : ''}`} aria-pressed={estate === e} onClick={() => onChange(estatePoint(e), e)}>
            {e}
          </button>
        ))}
      </div>
    </>
  )
}

/** What is left to do before orders can come in: items, then the Open switch. */
export function SetupCard({ shop, onItems, onOpen }: { shop: Shop; onItems: () => void; onOpen: () => void }) {
  const store = useStore()
  const n = store.items.filter((i) => i.shopId === shop.id).length
  if (n > 0 && shop.isOpen) return null
  return (
    <div className="setup-card">
      <b>{n === 0 ? 'Step 1 of 2: add what you sell' : 'Step 2 of 2: open your shop'}</b>
      <p>{n === 0 ? 'One item with a price is enough to start.' : 'Customers can order as soon as you are open. Close any time with the switch at the top.'}</p>
      <button className="btn btn-primary btn-block" onClick={n === 0 ? onItems : onOpen}>
        <Icon name={n === 0 ? 'plus' : 'store'} size={18} /> {n === 0 ? 'Add my first item' : 'Open my shop now'}
      </button>
    </div>
  )
}

/** Name, phone, hours and money details. */
export function ShopDetailsSheet({ shop, open, onClose, onTill }: { shop: Shop; open: boolean; onClose: () => void; onTill: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Shop details">
      {open && (
        <>
          <button className="pay-opt till-row" onClick={onTill}>
            <span className="mpesa-logo">M</span>
            <span className="grow">
              <b>{shop.mpesaTill ? `M-Pesa till ${shop.mpesaTill}` : 'No M-Pesa till yet'}</b>
              <small>{shop.mpesaTill ? 'Customers pay you here' : 'You take cash. Add your till number'}</small>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
          <DetailsForm shop={shop} onDone={onClose} />
        </>
      )}
    </Sheet>
  )
}

const MAX_FEE = 10_000 // KSh, the database's limit

function DetailsForm({ shop, onDone }: { shop: Shop; onDone: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [name, setName] = useState(shop.name)
  const [phone, setPhone] = useState(shop.phone)
  const [hours, setHours] = useState(shop.hours)
  const [fee, setFee] = useState(String(shop.deliveryFee))
  const [min, setMin] = useState(String(shop.minOrder))
  const [prep, setPrep] = useState(String(shop.prepMins))
  const [pin, setPin] = useState<LatLng>({ lat: shop.lat, lng: shop.lng })
  const [estate, setEstate] = useState(shop.estate)
  const [moving, setMoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const digits = (set: (v: string) => void) => (e: { target: { value: string } }) => set(e.target.value.replace(/\D/g, '').slice(0, 5))
  const ok = name.trim().length > 1 && validPhone(phone) && fee !== '' && Number(fee) <= MAX_FEE && min !== '' && Number(prep) >= 1 && Number(prep) <= 240

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await store.updateShop(shop.id, {
        name: name.trim(),
        phone: phone.replace(/\s/g, ''),
        hours: hours.trim(),
        deliveryFee: Number(fee),
        minOrder: Number(min),
        prepMins: Number(prep),
        estate,
        pin,
      })
      toast('Shop details saved')
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="form">
      <label className="field">
        <span>Shop name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      </label>
      <label className="field">
        <span>Phone number</span>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        {!validPhone(phone) && <small className="error">Use a number like 0712 345 678</small>}
      </label>
      <label className="field">
        <span>Opening hours</span>
        <input value={hours} onChange={(e) => setHours(e.target.value)} placeholder="7am – 8pm" maxLength={60} />
      </label>
      <div className="two">
        <label className="field">
          <span>Delivery fee (KSh)</span>
          <input value={fee} onChange={digits(setFee)} inputMode="numeric" />
          {Number(fee) > MAX_FEE && <small className="error">Up to KSh 10,000</small>}
        </label>
        <label className="field">
          <span>Smallest order (KSh)</span>
          <input value={min} onChange={digits(setMin)} inputMode="numeric" />
        </label>
      </div>
      <label className="field">
        <span>Minutes to pack an order</span>
        <input value={prep} onChange={digits(setPrep)} inputMode="numeric" />
        {prep !== '' && (Number(prep) < 1 || Number(prep) > 240) && <small className="error">From 1 to 240 minutes</small>}
      </label>
      <div className="field">
        <span>Where the shop is: {estate}</span>
        {moving ? (
          <ShopSpot
            pin={pin}
            estate={estate}
            onChange={(q, e) => {
              setPin(q)
              setEstate(e)
            }}
          />
        ) : (
          <button type="button" className="btn btn-soft" onClick={() => setMoving(true)}>
            <Icon name="pin" size={18} /> Move the pin on the map
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={!ok || busy} onClick={save}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </div>
  )
}
