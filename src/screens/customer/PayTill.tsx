import { useState } from 'react'
import { demoCode, ksh, orderTotal, useStore } from '../../store'
import { findCode, needsCheck, needsPayment } from '../../till'
import type { Order, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import { CallLink, useToast } from '../../ui/kit'

/**
 * Paying the shop's till, on the order's own page: the till and the amount, then the code. After that,
 * what the shop said about it. Shows nothing for cash orders.
 */
export function PayTill({ order, shop }: { order: Order; shop: Shop }) {
  const [again, setAgain] = useState(false)
  if (order.payment !== 'mpesa_till' || !order.till) return null
  const total = ksh(orderTotal(order))

  if (order.status === 'cancelled') {
    if (order.refund === 'due')
      return (
        <div className="pay-card late">
          <span className="mpesa-logo">M</span>
          <div className="grow">
            <b>{order.paymentStatus === 'paid' ? `${shop.owner} has to send ${total} back` : `Paid already? ${shop.owner} has to send ${total} back`}</b>
            <small>The money went to the shop's till, not to Jirani. Call them if it does not come. Your code: {order.mpesaCode}</small>
          </div>
        </div>
      )
    if (order.refund === 'sent')
      return (
        <div className="pay-card paid">
          <span className="mpesa-logo">M</span>
          <div className="grow">
            <b>{shop.owner} says {total} was sent back</b>
            <small>Check your M-Pesa messages. Not there? Call the shop. Your code: {order.mpesaCode}</small>
          </div>
        </div>
      )
    if (order.mpesaCode)
      return (
        <div className="pay-card late">
          <span className="mpesa-logo">M</span>
          <div className="grow">
            <b>{shop.owner} says no money came</b>
            <small>With the code {order.mpesaCode}. If M-Pesa did take it, call the shop and read them your message.</small>
          </div>
        </div>
      )
    return again ? (
      <div className="pay-box">
        <b>Type your M-Pesa code</b>
        <p>{shop.owner} then sees that {total} has to go back to you.</p>
        <CodeForm order={order} label="Tell the shop" />
      </div>
    ) : (
      <button className="text-btn" onClick={() => setAgain(true)}>
        Did you already pay? Tell the shop
      </button>
    )
  }

  if (order.paymentStatus === 'paid')
    return (
      <div className="pay-card paid">
        <span className="mpesa-logo">M</span>
        <div className="grow">
          <b>Paid {total}</b>
          <small>
            {shop.owner} got the money{order.mpesaCode ? ` · ${order.mpesaCode}` : ''}. Nothing to pay the rider
          </small>
        </div>
        <Icon name="check" size={20} stroke={2.5} />
      </div>
    )

  if (needsCheck(order) && !again)
    return (
      <div className="pay-card">
        <span className="mpesa-logo">M</span>
        <div className="grow">
          <b>{shop.owner} is checking your payment</b>
          <small>
            {total} to till {order.till} · code {order.mpesaCode}
          </small>
          <button className="text-btn" onClick={() => setAgain(true)}>
            Wrong code? Change it
          </button>
        </div>
      </div>
    )

  if (!needsPayment(order) && !again) return null
  return (
    <div className="pay-box">
      {order.paymentStatus === 'failed' && (
        <div className="pay-late">
          <b>
            {shop.owner} can't find {total}
          </b>
          <p>Compare the till, the amount and the code with your M-Pesa message. Don't pay twice: call the shop if M-Pesa already took the money.</p>
          <CallLink phone={shop.phone} label={`Call ${shop.owner}`} />
        </div>
      )}
      <b className="pay-title">Pay {shop.name} with M-Pesa</b>
      <div className="pay-facts">
        <Copy label="Till number" value={order.till} />
        <Copy label="Amount" value={String(orderTotal(order))} show={total} />
      </div>
      <ol className="pay-steps">
        <li>
          In M-Pesa choose <b>Lipa na M-Pesa</b>, then <b>Buy Goods</b>.
        </li>
        <li>Put in the till number and the full amount. It covers delivery{order.tip ? ' and the tip' : ''}.</li>
        <li>Check the name M-Pesa shows before your PIN. If it looks wrong, stop and call the shop.</li>
        <li>Come back here with the code from the message.</li>
      </ol>
      <CodeForm order={order} label={order.paymentStatus === 'failed' ? 'Ask the shop to look again' : 'I have paid'} onSent={() => setAgain(false)} />
      <small className="hint-text">You pay the shop directly. Jirani never holds your money or asks for your PIN.</small>
    </div>
  )
}

function Copy({ label, value, show }: { label: string; value: string; show?: string }) {
  const toast = useToast()
  return (
    <button
      className="pay-fact"
      aria-label={`Copy ${label.toLowerCase()} ${value}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          toast(`${label} copied`)
        } catch {
          toast(`${label}: ${value}`, 'bell') // copying is blocked on this phone: they can still read it
        }
      }}
    >
      <small>{label}</small>
      <b>{show ?? value}</b>
      <span>Copy</span>
    </button>
  )
}

function CodeForm({ order, label, onSent }: { order: Order; label: string; onSent?: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const send = async (text: string) => {
    if (busy) return
    const code = findCode(text)
    if (!code) return setError('The code has 10 letters and numbers. It is at the start of your M-Pesa message')
    setError('')
    setBusy(true)
    if (await store.sendCode(order.id, code)) {
      toast('Sent to the shop to check', 'check')
      onSent?.()
    }
    setBusy(false)
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        void send(typed)
      }}
    >
      <label className="field">
        <span>M-Pesa code (or paste the whole message)</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="10 letters and numbers" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={600} />
        {error && <small className="error">{error}</small>}
      </label>
      <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
        {busy ? 'Sending…' : label}
      </button>
      {store.mode === 'demo' && (
        <button className="btn btn-soft btn-block" type="button" onClick={() => void send(demoCode())}>
          Demo: use a made-up code
        </button>
      )}
    </form>
  )
}
