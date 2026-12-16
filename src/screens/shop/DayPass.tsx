import { useEffect, useState } from 'react'
import { DAILY_PASS, dayKey, dayLabel, hadSale } from '../../pricing'
import { clock, ksh, useStore } from '../../store'
import type { DayPass, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import { Sheet, useToast } from '../../ui/kit'

/** Status card at the top of the shop dashboard. */
export function PassCard({ shop, onOpen }: { shop: Shop; onOpen: () => void }) {
  const store = useStore()
  const today = store.passes.find((p) => p.shopId === shop.id && p.date === dayKey())
  const sold = hadSale(shop.id, dayKey(), store.orders)

  if (!today)
    return (
      <button className="pass-card none" onClick={onOpen}>
        <span className="pass-ticket">
          <Icon name="sparkle" size={26} />
        </span>
        <span className="grow">
          <b>Start selling today · {ksh(DAILY_PASS[shop.category])}</b>
          <small>One payment for the whole day. No sale, money back.</small>
        </span>
        <Icon name="chevronRight" />
      </button>
    )

  return (
    <button className="pass-card active" onClick={onOpen}>
      <span className="pass-ticket">
        <Icon name="check" size={26} stroke={2.5} />
      </span>
      <span className="grow">
        <b>Today's pass is active</b>
        <small>{sold ? 'First sale done. Your pass has paid for itself' : 'No sale today = full refund at midnight'}</small>
      </span>
      <Icon name="chevronRight" />
    </button>
  )
}

type Step = 'info' | 'stk' | 'done'

export function PassSheet({ shop, open, onClose }: { shop: Shop; open: boolean; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const price = DAILY_PASS[shop.category]
  const today = store.passes.find((p) => p.shopId === shop.id && p.date === dayKey())
  const history = store.passes.filter((p) => p.shopId === shop.id).sort((a, b) => b.date.localeCompare(a.date))
  const [step, setStep] = useState<Step>('info')
  const [paid, setPaid] = useState<DayPass | null>(null)

  useEffect(() => {
    if (open) setStep('info')
  }, [open])

  // Demo: simulate the M-Pesa STK push (customer enters PIN on their phone)
  useEffect(() => {
    if (step !== 'stk') return
    const t = setTimeout(() => {
      const p = store.buyPass(shop.id)
      setPaid(p)
      setStep('done')
      toast(`Pass active. ${shop.name} is open`, 'check')
    }, 2200)
    return () => clearTimeout(t)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  const refunded = history.filter((p) => p.status === 'refunded').reduce((s, p) => s + p.price, 0)

  return (
    <Sheet open={open} onClose={onClose} title={step === 'done' ? "You're open!" : 'Jirani daily pass'}>
      {step === 'stk' && (
        <div className="stk">
          <div className="stk-phone">
            <Icon name="phone" size={34} />
          </div>
          <h3>Check your phone</h3>
          <p>
            Enter your M-Pesa PIN to pay <b>{ksh(price)}</b> to Jirani from {shop.phone}.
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
            M-Pesa ref <b>{paid.mpesaRef}</b> · {ksh(paid.price)} · {clock(paid.paidAt)}. Customers in your estate can now order from you.
          </p>
          <button className="btn btn-primary btn-block" onClick={onClose}>
            Start getting orders
          </button>
        </div>
      )}

      {step === 'info' && (
        <>
          <div className="pass-hero">
            <small>{today ? 'Active today' : 'Sell all day for'}</small>
            <div className="pass-price">
              {ksh(price)} <span>/ day</span>
            </div>
            <small>No commission on your sales. Keep 100% of what you sell.</small>
          </div>

          <ul className="perks">
            <li>
              <span>
                <Icon name="store" size={18} />
              </span>
              <div>
                <b>Open to every customer near you</b>
                <small>Your shop shows up in the app all day</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="wallet" size={18} />
              </span>
              <div>
                <b>Customers pay you directly</b>
                <small>M-Pesa to your till or cash. Jirani never holds your money</small>
              </div>
            </li>
            <li>
              <span>
                <Icon name="bike" size={18} />
              </span>
              <div>
                <b>Use your own riders</b>
                <small>Delivery fees and tips go to your riders</small>
              </div>
            </li>
          </ul>

          <div className="guarantee">
            <Icon name="shield" size={26} />
            <span>
              <b>Sale guarantee:</b> if you don't make a single sale today, we refund the {ksh(price)} to your M-Pesa.
            </span>
          </div>

          {!today ? (
            <button className="btn btn-primary btn-block btn-lg" onClick={() => setStep('stk')}>
              Pay with M-Pesa
              <span>{ksh(price)}</span>
            </button>
          ) : (
            <p className="hint-text">
              Paid {clock(today.paidAt)} · M-Pesa ref {today.mpesaRef}
            </p>
          )}

          {history.length > 0 && (
            <>
              <h2 className="panel-h">Your passes</h2>
              {refunded > 0 && <p className="hint-text">{ksh(refunded)} refunded so far through the sale guarantee.</p>}
              <div className="pass-history">
                {history.slice(0, 7).map((p) => (
                  <div key={p.id} className="row">
                    <span>
                      <b>{dayLabel(p.date)}</b> · {ksh(p.price)}
                    </span>
                    <span className={`pass-badge ${p.status === 'used' ? 'earned' : p.status}`}>
                      {p.status === 'active' ? 'Active' : p.status === 'used' ? 'Sold' : 'Refunded'}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Sheet>
  )
}
