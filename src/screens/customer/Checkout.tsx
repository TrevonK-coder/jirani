import { useState } from 'react'
import { ESTATES } from '../../data/seed'
import { etaLabel, ksh, subtotal, useStore, validPhone } from '../../store'
import type { PaymentMethod } from '../../types'
import { Icon } from '../../ui/Icon'
import { AppBar, Empty, Sheet, useToast } from '../../ui/kit'
import type { CustomerNav } from './CustomerApp'

const TIPS = [0, 20, 50, 100]

export default function Checkout({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const lines = store.basketLines()
  const shop = store.shops.find((s) => s.id === store.basket.shopId)
  const p = store.profile

  const [name, setName] = useState(p.name)
  const [phone, setPhone] = useState(p.phone)
  const [estate, setEstate] = useState(p.estate)
  const [landmark, setLandmark] = useState(p.landmark)
  const [note, setNote] = useState('')
  const [tip, setTip] = useState(20)
  const [payment, setPayment] = useState<PaymentMethod>(shop?.mpesaTill ? 'mpesa_till' : 'cash')
  const [pin, setPin] = useState<{ lat: number; lng: number } | undefined>()
  const [pinMsg, setPinMsg] = useState('')
  const [addrOpen, setAddrOpen] = useState(!p.landmark)
  const [tried, setTried] = useState(false)

  if (!shop || lines.length === 0) {
    return (
      <>
        <AppBar title="Checkout" onBack={nav.back} />
        <Empty icon="box" title="Nothing to check out" text="Your basket is empty." />
      </>
    )
  }

  const sub = subtotal(lines)
  const total = sub + shop.deliveryFee + tip
  const errors = {
    name: !name.trim() ? 'Add your name so the rider knows who to ask for' : '',
    phone: !validPhone(phone) ? 'Use a number like 0712 345 678' : '',
    landmark: landmark.trim().length < 5 ? 'Describe where the rider should come' : '',
  }
  const ok = !errors.name && !errors.phone && !errors.landmark

  const locate = () => {
    if (!navigator.geolocation) return setPinMsg('Location is not available on this phone.')
    setPinMsg('Finding you…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setPinMsg('Pin added. The rider can open it in Maps.')
      },
      () => setPinMsg("Couldn't get your location. The landmark is enough."),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const place = () => {
    setTried(true)
    if (!ok) {
      if (errors.landmark) setAddrOpen(true)
      return
    }
    const customer = { name: name.trim(), phone: phone.replace(/\s/g, ''), estate, landmark: landmark.trim() }
    const order = store.placeOrder({ customer, note, tip, payment, pin })
    if (order) {
      toast(`Order sent to ${shop.owner}`, 'check')
      nav.afterOrder(order.id)
    }
  }

  return (
    <div className="page checkout">
      <AppBar title="Checkout" subtitle={shop.name} onBack={nav.back} />

      <section className="card">
        <div className="card-title">
          <Icon name="pin" />
          <h2>Delivery address</h2>
        </div>
        <button className={`address ${tried && errors.landmark ? 'has-error' : ''}`} onClick={() => setAddrOpen(true)}>
          <div className="grow">
            <b>{estate}</b>
            <small>{landmark || 'Add a landmark for the rider'}</small>
          </div>
          <span className="text-btn">Change</span>
        </button>
        <div className="eta-row">
          <Icon name="clock" size={18} />
          Arrives in about <b>{etaLabel(shop)}</b>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="user" />
          <h2>Your details</h2>
        </div>
        <div className="form">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Faith Chebet" autoComplete="name" />
            {tried && errors.name && <small className="error">{errors.name}</small>}
          </label>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" autoComplete="tel" />
            {(tried || phone.length >= 10) && errors.phone && <small className="error">{errors.phone}</small>}
          </label>
          <label className="field">
            <span>Note for {shop.owner} (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Please pick ripe avocados" />
          </label>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="heart" />
          <h2>Tip your rider</h2>
        </div>
        <p className="card-sub">100% goes to {shop.owner}'s rider.</p>
        <div className="tip-row">
          {TIPS.map((t) => (
            <button key={t} className={`tip ${tip === t ? 'on' : ''}`} onClick={() => setTip(t)}>
              {t === 0 ? 'No tip' : ksh(t)}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <Icon name="wallet" />
          <h2>Payment</h2>
        </div>
        <div className="pay-options">
          {shop.mpesaTill && (
            <button className={`pay-opt ${payment === 'mpesa_till' ? 'on' : ''}`} onClick={() => setPayment('mpesa_till')} aria-pressed={payment === 'mpesa_till'}>
              <span className="mpesa-logo">M</span>
              <span className="grow">
                <b>M-Pesa</b>
                <small>Buy Goods · Till {shop.mpesaTill}</small>
              </span>
              <span className="radio" />
            </button>
          )}
          <button className={`pay-opt ${payment === 'cash' ? 'on' : ''}`} onClick={() => setPayment('cash')} aria-pressed={payment === 'cash'}>
            <span className="cash-logo">
              <Icon name="cash" size={20} />
            </span>
            <span className="grow">
              <b>Cash on delivery</b>
              <small>Pay the rider when it arrives</small>
            </span>
            <span className="radio" />
          </button>
        </div>
      </section>

      <section className="card totals">
        <div className="row">
          <span>Items ({lines.reduce((n, l) => n + l.qty, 0)})</span>
          <span>{ksh(sub)}</span>
        </div>
        <div className="row">
          <span>Delivery</span>
          <span>{ksh(shop.deliveryFee)}</span>
        </div>
        {tip > 0 && (
          <div className="row">
            <span>Rider tip</span>
            <span>{ksh(tip)}</span>
          </div>
        )}
        <div className="row total">
          <span>Total</span>
          <span>{ksh(total)}</span>
        </div>
      </section>

      <div className="bottom-cta">
        <button className="btn btn-primary btn-block btn-lg" onClick={place}>
          Place order
          <span>{ksh(total)}</span>
        </button>
      </div>

      <Sheet open={addrOpen} onClose={() => setAddrOpen(false)} title="Delivery address">
        <div className="form">
          <div className="field">
            <span>Estate</span>
            <div className="chips wrap">
              {ESTATES.map((e) => (
                <button key={e} className={`chip ${estate === e ? 'on' : ''}`} onClick={() => setEstate(e)}>
                  {e}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Landmark</span>
            <textarea rows={3} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Blue gate next to AIC church, 3rd house on the left" />
            {tried && errors.landmark && <small className="error">{errors.landmark}</small>}
          </label>
          <button className="btn btn-soft" onClick={locate}>
            <Icon name="navigation" size={18} /> Use my current location
          </button>
          {pinMsg && <small className="hint-text">{pinMsg}</small>}
          <button className="btn btn-primary btn-block" onClick={() => setAddrOpen(false)}>
            Done
          </button>
        </div>
      </Sheet>
    </div>
  )
}
