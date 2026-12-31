import { useState } from 'react'
import { ksh, orderTotal, useStore } from '../../store'
import { cleanTill, needsCheck, tillProblem } from '../../till'
import type { Order, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import { CallLink, Sheet, useToast } from '../../ui/kit'

/** On the shop's first screen until it has a till: existing shops see it as much as new ones. */
export function TillCard({ shop, onOpen }: { shop: Shop; onOpen: () => void }) {
  const store = useStore()
  if (shop.mpesaTill || !store.ownsShop(shop.id)) return null
  return (
    <button className="pass-card none till-card" onClick={onOpen}>
      <span className="mpesa-logo">M</span>
      <span className="grow">
        <b>Add your M-Pesa till number</b>
        <small>Customers then pay you by M-Pesa when they order. Until then you take cash.</small>
      </span>
      <Icon name="chevronRight" />
    </button>
  )
}

export function TillSheet({ shop, open, onClose }: { shop: Shop; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Your M-Pesa till">
      {open && <TillForm shop={shop} onDone={onClose} />}
    </Sheet>
  )
}

function TillForm({ shop, onDone }: { shop: Shop; onDone: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [till, setTill] = useState('')
  const [again, setAgain] = useState('')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [stopping, setStopping] = useState(false)
  const digits = cleanTill(till)
  const bad = tillProblem(till)
  const differs = digits !== cleanTill(again)

  const save = async (value: string) => {
    setBusy(true)
    setError('')
    try {
      await store.setTill(shop.id, value)
      toast(value ? `Customers now pay till ${value}` : 'You now take cash')
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  if (!store.ownsShop(shop.id))
    return (
      <p className="sheet-text">
        {shop.mpesaTill ? `Customers pay till ${shop.mpesaTill}. ` : 'This shop takes cash. '}Only the shop's owner can change this.
      </p>
    )
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!busy && !bad && !differs) void save(digits)
      }}
    >
      <p className="sheet-text">
        {shop.mpesaTill ? (
          <>
            Customers pay till <b>{shop.mpesaTill}</b>. Type a new number to change it. Orders already placed keep the old one.
          </>
        ) : (
          <>The number on your "Lipa na M-Pesa, Buy Goods" sticker. The money goes straight to you, never through Jirani.</>
        )}
      </p>
      <label className="field">
        <span>Till number (Buy Goods)</span>
        <input value={till} onChange={(e) => setTill(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="5 to 7 digits" maxLength={16} />
        {(tried || till.length >= 7) && bad && <small className="error">{bad}</small>}
      </label>
      <label className="field">
        <span>Type it again</span>
        <input value={again} onChange={(e) => setAgain(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="The same number" maxLength={16} />
        {tried && !bad && differs && <small className="error">The two numbers are not the same</small>}
      </label>
      <p className="hint-text">Not a paybill, a store number or a phone number. One wrong digit pays someone else, so check it on the sticker.</p>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save my till'}
      </button>
      {shop.mpesaTill &&
        (stopping ? (
          <div className="sheet-actions">
            <button type="button" className="btn btn-soft" onClick={() => setStopping(false)}>
              Keep the till
            </button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void save('')}>
              Yes, take cash
            </button>
          </div>
        ) : (
          <button type="button" className="text-btn danger" onClick={() => setStopping(true)}>
            Remove the till and take cash
          </button>
        ))}
    </form>
  )
}

/** A new order that is paid on the till: what to look for, and the shop's answer. */
export function CheckPayment({ order, onAccepted, onDecline }: { order: Order; onAccepted: () => void; onDecline: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const total = ksh(orderTotal(order))
  const check = needsCheck(order)
  const answer = async (arrived: boolean) => {
    if (busy) return
    setBusy(true)
    const ok = await store.tillPayment(order.id, arrived)
    setBusy(false)
    if (!ok) return
    toast(arrived ? 'Paid and accepted. Start packing!' : `${order.customerName} is asked to check`, arrived ? 'box' : 'bell')
    if (arrived) onAccepted()
  }
  const yes = (
    <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void answer(true)}>
      <Icon name="check" size={18} stroke={2.5} /> {total} is there. Accept
    </button>
  )
  return (
    <>
      <div className={`check-pay ${check ? 'on' : ''}`}>
        {check ? (
          <>
            <b>Look in your M-Pesa for {total}</b>
            <p>
              Code <strong className="code">{order.mpesaCode}</strong> · till {order.till}. Customers can mistype or make up a code, so accept only when you see the money.
            </p>
            {yes}
            <button className="btn btn-soft btn-block" disabled={busy} onClick={() => void answer(false)}>
              Not there, or wrong amount
            </button>
          </>
        ) : (
          <>
            <b>{order.paymentStatus === 'failed' ? `You could not find ${total}` : `Not paid yet: ${total}`}</b>
            <p>
              {order.paymentStatus === 'failed' ? `${order.customerName} is asked to check${order.mpesaCode ? ` the code ${order.mpesaCode}` : ''}.` : `${order.customerName} pays your till ${order.till}, then sends the code.`} Don't pack it yet.
            </p>
            {sure ? (
              yes
            ) : (
              <button className="text-btn" onClick={() => setSure(true)}>
                The money is already there
              </button>
            )}
          </>
        )}
      </div>
      <div className="m-actions">
        <CallLink phone={order.customerPhone} label="Call" />
        <button className="btn btn-soft danger" onClick={onDecline}>
          Decline
        </button>
      </div>
    </>
  )
}

/** Cancelled orders whose money is, or may be, on the shop's till. Stays until the shop answers. */
export function MoneyBack({ orders }: { orders: Order[] }) {
  if (orders.length === 0) return null
  return (
    <div className="m-orders">
      {orders.map((o) => (
        <BackRow key={o.id} order={o} />
      ))}
    </div>
  )
}

function BackRow({ order }: { order: Order }) {
  const store = useStore()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const total = ksh(orderTotal(order))
  const confirmed = order.paymentStatus === 'paid'
  const answer = async (sent: boolean) => {
    if (busy) return
    setBusy(true)
    if (await store.tillRefund(order.id, sent)) toast(sent ? `${order.customerName} can see you sent it back` : 'Saved: no money came')
    setBusy(false)
  }
  return (
    <article className="m-order money-back">
      <b>
        Cancelled: {confirmed ? `send ${total} back` : `did ${total} arrive?`} · {order.customerName}
      </b>
      <p>
        {order.id}
        {order.mpesaCode ? ` · code ${order.mpesaCode}` : ''}. {confirmed ? 'Send it' : 'If it did, send it back'} from your own M-Pesa to {order.customerPhone}. Jirani can't do it for you. Call them first to be sure of the number.
      </p>
      <div className="m-actions">
        <CallLink phone={order.customerPhone} label="Call" />
        <button className="btn btn-primary grow" disabled={busy} onClick={() => void answer(true)}>
          I sent it back
        </button>
      </div>
      {!confirmed && (
        <button className="text-btn" disabled={busy} onClick={() => void answer(false)}>
          No money came
        </button>
      )}
    </article>
  )
}
