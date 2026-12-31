import { useEffect, useState } from 'react'
import { MARKET, PLAN_LABEL, breakEven } from '../../market'
import type { ShopPlan } from '../../market'
import { DAILY_PASS, dayKey, dayLabel, hadSale } from '../../pricing'
import { clock, ksh, kshMinor, subtotal, useStore } from '../../store'
import type { DayPass, Shop } from '../../types'
import { Icon } from '../../ui/Icon'
import { Segmented, Sheet, useToast } from '../../ui/kit'

const pct = `${Math.round(MARKET.commissionRate * 100)}%`

/** Status card at the top of the shop dashboard. */
export function PassCard({ shop, onOpen }: { shop: Shop; onOpen: () => void }) {
  const store = useStore()
  const today = store.passes.find((p) => p.shopId === shop.id && p.date === dayKey())
  const sold = hadSale(shop.id, dayKey(), store.orders)

  if (shop.plan === 'commission') {
    const owed = store.feesOwed(shop.id)
    return (
      <button className="pass-card active" onClick={onOpen}>
        <span className="pass-ticket">
          <Icon name="wallet" size={26} />
        </span>
        <span className="grow">
          <b>Pay per sale · {pct} of each delivered order</b>
          <small>{owed > 0 ? `${kshMinor(owed)} in fees to settle` : 'No fees owed. No sale, no fee'}</small>
        </span>
        <Icon name="chevronRight" />
      </button>
    )
  }

  if (store.mode === 'real')
    return (
      <button className="pass-card none" onClick={onOpen}>
        <span className="pass-ticket">
          <Icon name="wallet" size={26} />
        </span>
        <span className="grow">
          <b>Choose how you pay Jirani</b>
          <small>You need this to open</small>
        </span>
        <Icon name="chevronRight" />
      </button>
    )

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

type Step = 'info' | 'stk' | 'done' | 'fee-stk' | 'fee-done'

export function PassSheet({ shop, open, onClose }: { shop: Shop; open: boolean; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const real = store.mode === 'real' // no M-Pesa yet: pay per sale only, and nothing to pay in the app
  const price = DAILY_PASS[shop.category]
  const today = store.passes.find((p) => p.shopId === shop.id && p.date === dayKey())
  const history = store.passes.filter((p) => p.shopId === shop.id).sort((a, b) => b.date.localeCompare(a.date))
  const [step, setStep] = useState<Step>('info')
  const [paid, setPaid] = useState<DayPass | null>(null)
  const [feeReceipt, setFeeReceipt] = useState<{ ref: string; amount: number } | null>(null)
  const owed = store.feesOwed(shop.id)
  const isToday = (t?: number) => !!t && dayKey(t) === dayKey()
  const soldToday = store.orders.filter((o) => o.shopId === shop.id && o.status === 'delivered' && isToday(o.times.delivered))
  const salesToday = soldToday.reduce((s, o) => s + subtotal(o.lines), 0)
  const feesToday = store.ledger.filter((t) => t.shopId === shop.id && t.kind === 'commission' && isToday(t.at)).reduce((s, t) => s + t.lines[0].debit, 0)
  const feeHistory = store.ledger.filter((t) => t.shopId === shop.id && (t.kind === 'commission' || t.kind === 'commission_paid')).slice(0, 8)

  const switchPlan = (plan: ShopPlan) => {
    if (plan === shop.plan) return
    store.setPlan(shop.id, plan)
    toast(plan === 'commission' ? `Now paying ${pct} per sale. No daily fee` : 'Now on the daily pass', 'check')
  }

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

  // Demo: settle pay-per-sale fees with an M-Pesa prompt.
  useEffect(() => {
    if (step !== 'fee-stk') return
    const amount = owed
    const t = setTimeout(() => {
      const r = store.payFees(shop.id)
      if (r) setFeeReceipt({ ref: r, amount })
      setStep('fee-done')
      toast('Fees paid. Thank you!', 'check')
    }, 2200)
    return () => clearTimeout(t)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  const refunded = history.filter((p) => p.status === 'refunded').reduce((s, p) => s + p.price, 0)

  return (
    <Sheet open={open} onClose={onClose} title={step === 'done' ? "You're open!" : step === 'fee-done' ? 'Fees paid' : 'How you pay Jirani'}>
      {step === 'info' && !real && (
        <div className="plan-switch">
          <Segmented
            value={shop.plan}
            onChange={switchPlan}
            options={[
              { value: 'pass', label: PLAN_LABEL.pass },
              { value: 'commission', label: PLAN_LABEL.commission },
            ]}
          />
          <small>
            Selling more than about {ksh(breakEven(shop.category))} a day? The daily pass costs you less. Switch any time.
          </small>
        </div>
      )}

      {step === 'fee-stk' && (
        <div className="stk">
          <div className="stk-phone">
            <Icon name="phone" size={34} />
          </div>
          <h3>Check your phone</h3>
          <p>
            Enter your M-Pesa PIN to pay <b>{kshMinor(owed)}</b> in fees to Jirani from {shop.phone}.
          </p>
          <span className="spinner" style={{ borderColor: 'var(--line)', borderTopColor: 'var(--mpesa)' }} />
          <small>Demo: this confirms automatically</small>
        </div>
      )}

      {step === 'fee-done' && (
        <div className="stk">
          <div className="done-badge">
            <Icon name="check" size={30} stroke={3} />
          </div>
          <h3>All settled</h3>
          {feeReceipt && (
            <p>
              M-Pesa ref <b>{feeReceipt.ref}</b> · {kshMinor(feeReceipt.amount)}
            </p>
          )}
          <button className="btn btn-primary btn-block" onClick={onClose}>
            Done
          </button>
        </div>
      )}

      {step === 'info' && shop.plan === 'commission' && (
        <>
          <div className="pass-hero">
            <small>Pay only when you sell</small>
            <div className="pass-price">
              {pct} <span>/ sale</span>
            </div>
            <small>Of the goods only. Delivery fees and tips stay with your rider.</small>
          </div>

          <div className="money-sum">
            <div>
              <small>Sales today</small>
              <b>{ksh(salesToday)}</b>
            </div>
            <div>
              <small>Jirani fees</small>
              <b>{kshMinor(feesToday)}</b>
            </div>
            <div>
              <small>You keep</small>
              <b>{kshMinor(salesToday * MARKET.minorUnits - feesToday)}</b>
            </div>
          </div>

          {owed > 0 && real ? (
            <p className="hint-text">
              You owe Jirani <b>{kshMinor(owed)}</b> so far. You can't pay it in the app yet: Jirani will contact you.
            </p>
          ) : owed > 0 ? (
            <button className="btn btn-primary btn-block btn-lg" onClick={() => setStep('fee-stk')}>
              Pay fees with M-Pesa
              <span>{kshMinor(owed)}</span>
            </button>
          ) : (
            <p className="hint-text">Nothing to pay right now. Fees are added when an order is delivered.</p>
          )}

          {feeHistory.length > 0 && (
            <>
              <h2 className="panel-h">Fees</h2>
              <div className="pass-history">
                {feeHistory.map((t) => (
                  <div key={t.id} className="row">
                    <span>
                      <b>{t.kind === 'commission' ? `Order ${t.ref}` : `Paid · ${t.ref}`}</b> · {clock(t.at)}
                    </span>
                    <span className={`pass-badge ${t.kind === 'commission' ? 'active' : 'earned'}`}>
                      {t.kind === 'commission' ? `+ ${kshMinor(t.lines[0].debit)}` : `− ${kshMinor(t.lines[0].debit)}`}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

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

      {step === 'info' && shop.plan === 'pass' && real && (
        <>
          <p className="sheet-text">The daily pass starts when M-Pesa is connected. For now, pay {pct} of the goods on each delivered order, and nothing when you don't sell.</p>
          <button
            className="btn btn-primary btn-block"
            onClick={() => {
              store.setPlan(shop.id, 'commission')
              onClose()
            }}
          >
            Use pay per sale
          </button>
        </>
      )}
      {step === 'info' && shop.plan === 'pass' && !real && (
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
