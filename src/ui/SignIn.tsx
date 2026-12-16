import { useEffect, useState } from 'react'
import * as live from '../lib/live'
import { useStore, validPhone } from '../store'
import { Icon } from './Icon'
import { Sheet, useToast } from './kit'

/**
 * Sign in with a phone number and the code sent by SMS. Once signed in, orders are real:
 * saved in the database and seen live by the shop and its rider. Shop owners and riders
 * sign in with the number their shop or rider profile was registered with.
 */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [phone, setPhone] = useState(store.profile.phone)
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const close = () => {
    setStep('phone')
    setCode('')
    setError('')
    onClose()
  }
  const send = async () => {
    setBusy(true)
    setError('')
    try {
      await live.sendCode(phone)
      setStep('code')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const verify = async () => {
    setBusy(true)
    setError('')
    try {
      await live.verifyCode(phone, code)
      toast('Signed in. Your orders are now real', 'check')
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title={step === 'phone' ? 'Sign in with your phone' : 'Enter the code'}>
      {step === 'phone' ? (
        <div className="form">
          <p className="sheet-text">We'll send a 6-digit code by SMS. After you sign in, orders go to the real shop and its rider.</p>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" autoComplete="tel" />
            {phone.length >= 10 && !validPhone(phone) && <small className="error">Use a number like 0712 345 678</small>}
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !validPhone(phone)} onClick={send}>
            <Icon name="message" size={18} /> {busy ? 'Sending…' : 'Send code'}
          </button>
        </div>
      ) : (
        <div className="form">
          <p className="sheet-text">Sent to {phone}. It can take a minute to arrive.</p>
          <label className="field">
            <span>Code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || code.length < 6} onClick={verify}>
            <Icon name="shield" size={18} /> {busy ? 'Checking…' : 'Sign in'}
          </button>
          <button className="text-btn" onClick={() => setStep('phone')}>
            Use another number
          </button>
        </div>
      )}
    </Sheet>
  )
}

/** One row for menus: "Sign in for real orders", or who is signed in with a sign-out button. */
export function SignInRow() {
  const store = useStore()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  if (store.user)
    return (
      <button
        onClick={async () => {
          await store.signOut()
          toast('Signed out. Back to the demo', 'logout')
        }}
      >
        <Icon name="shield" />
        <span className="grow">
          Signed in · {store.user.phone}
          <small>Real orders from the database · tap to sign out</small>
        </span>
        <Icon name="logout" size={18} />
      </button>
    )
  return (
    <>
      <button onClick={() => setOpen(true)}>
        <Icon name="phone" />
        <span className="grow">
          Sign in with your phone
          <small>For real orders (testing). Without it you see the demo</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>
      <SignInSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Shows database errors from the store as toasts. */
export function NoticeToasts() {
  const { notice, clearNotice } = useStore()
  const toast = useToast()
  useEffect(() => {
    if (!notice) return
    toast(notice, 'bell')
    clearNotice()
  }, [notice, clearNotice, toast])
  return null
}
