import type { ReactNode } from 'react'
import type { Order, OrderStatus } from '../types'
import { ksh, orderTotal, statusLabel } from '../store'

export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          ←
        </button>
      ) : (
        <span className="icon-btn" />
      )}
      <h2>{title}</h2>
      <span className="topbar-right">{right}</span>
    </header>
  )
}

const FLOW: OrderStatus[] = ['placed', 'accepted', 'assigned', 'picked_up', 'delivered']

export function StatusSteps({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') return <p className="pill pill-bad">Cancelled</p>
  const at = FLOW.indexOf(status)
  return (
    <ol className="steps">
      {FLOW.map((s, idx) => (
        <li key={s} className={idx <= at ? 'done' : ''}>
          {statusLabel[s]}
        </li>
      ))}
    </ol>
  )
}

export function OrderSummary({ order }: { order: Order }) {
  return (
    <div className="summary">
      {order.lines.map((l) => (
        <div className="row" key={l.itemId}>
          <span>
            {l.qty} × {l.name} <small>({l.unit})</small>
          </span>
          <span>{ksh(l.price * l.qty)}</span>
        </div>
      ))}
      <div className="row muted">
        <span>Delivery</span>
        <span>{ksh(order.deliveryFee)}</span>
      </div>
      <div className="row total">
        <span>Total</span>
        <span>{ksh(orderTotal(order))}</span>
      </div>
      <div className="row muted">
        <span>Payment</span>
        <span>{order.payment === 'cash' ? 'Cash on delivery' : 'M-Pesa to shop till'}</span>
      </div>
    </div>
  )
}

export const CallButton = ({ phone, label = 'Call' }: { phone: string; label?: string }) => (
  <a className="btn btn-ghost" href={`tel:${phone}`}>
    📞 {label}
  </a>
)

export const timeAgo = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  return `${Math.round(m / 60)} h ago`
}
