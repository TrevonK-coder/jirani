import { useState } from 'react'
import { streetOnly } from '../../geo'
import { ksh, orderTotal, useStore, validPhone } from '../../store'
import { Icon } from '../../ui/Icon'
import { AppBar, Sheet, useToast } from '../../ui/kit'
import { SignInRow } from '../../ui/SignIn'
import { AddressSheet } from './AddressSheet'
import type { CustomerNav } from './CustomerApp'

export default function Account({ nav }: { nav: CustomerNav }) {
  const store = useStore()
  const toast = useToast()
  const demo = store.mode === 'demo'
  const p = store.profile
  const [edit, setEdit] = useState(false)
  const [name, setName] = useState(p.name)
  const [phone, setPhone] = useState(p.phone)
  const [addrOpen, setAddrOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const delivered = store.myOrders.filter((o) => o.status === 'delivered')
  const spent = delivered.reduce((s, o) => s + orderTotal(o), 0)
  const shopsUsed = new Set(delivered.map((o) => o.shopId)).size

  return (
    <div className="page">
      <AppBar title="Account" />
      <div className="profile-card">
        <div className="avatar avatar-lg">{(p.name || 'J')[0].toUpperCase()}</div>
        <div className="grow">
          <b>{p.name || 'Welcome to Jirani'}</b>
          <small>{p.phone || 'Add your details to order faster'}</small>
        </div>
        <button className="btn btn-soft btn-sm" onClick={() => setEdit(true)}>
          <Icon name="edit" size={16} /> Edit
        </button>
      </div>

      <div className="stat-row">
        <div>
          <b>{delivered.length}</b>
          <small>Orders</small>
        </div>
        <div>
          <b>{shopsUsed}</b>
          <small>Local shops supported</small>
        </div>
        <div>
          <b>{ksh(spent)}</b>
          <small>Spent locally</small>
        </div>
      </div>

      <div className="menu">
        {!demo && <SignInRow />}
        <button onClick={() => setAddrOpen(true)}>
          <Icon name="pin" />
          <span className="grow">
            Delivery address
            <small>
              {p.estate}
              {p.landmark ? ` · ${p.landmark}` : streetOnly(p.place, p.estate) ? ` · ${streetOnly(p.place, p.estate)}` : ''}
            </small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        <button onClick={() => nav.setTab('orders')}>
          <Icon name="receipt" />
          <span className="grow">Order history</span>
          <Icon name="chevronRight" size={18} />
        </button>
        <button onClick={nav.exit}>
          <Icon name="store" />
          <span className="grow">
            Switch to shop or rider app
            <small>For shop owners and boda riders</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        {demo && (
        <button onClick={() => setResetOpen(true)}>
          <Icon name="refresh" />
          <span className="grow">
            Reset demo
            <small>Clears orders and restores the sample shops</small>
          </span>
          <Icon name="chevronRight" size={18} />
        </button>
        )}
      </div>
      <p className="fine">Jirani{demo ? ' demo' : ''} · Made for Eldoret 🇰🇪</p>
      {demo && <p className="fine photo-credit">
        Product photos:{' '}
        <a href="https://github.com/TrevonK-coder/jirani/blob/main/docs/PHOTO_CREDITS.md" target="_blank" rel="noreferrer">
          Wikimedia Commons contributors (see credits)
        </a>
      </p>}

      <Sheet open={edit} onClose={() => setEdit(false)} title="Your details">
        <div className="form">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Faith Chebet" />
          </label>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" />
            {phone && !validPhone(phone) && <small className="error">Use a number like 0712 345 678</small>}
          </label>
          <button
            className="btn btn-primary btn-block"
            disabled={!!phone && !validPhone(phone)}
            onClick={() => {
              store.saveProfile({ name: name.trim(), phone: phone.replace(/\s/g, '') })
              setEdit(false)
              toast('Details saved')
            }}
          >
            Save
          </button>
        </div>
      </Sheet>

      <AddressSheet open={addrOpen} onClose={() => setAddrOpen(false)} title="Delivery address" />

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} title="Reset the demo?">
        <p className="sheet-text">This clears all demo orders and puts the sample shops, items and riders back.</p>
        <div className="sheet-actions">
          <button className="btn btn-soft" onClick={() => setResetOpen(false)}>
            Keep data
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              store.resetDemo()
              setResetOpen(false)
              toast('Demo reset', 'refresh')
            }}
          >
            Reset
          </button>
        </div>
      </Sheet>
    </div>
  )
}
