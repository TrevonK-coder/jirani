import { useEffect, useState } from 'react'
import * as live from '../lib/live'
import { useStore, validPhone } from '../store'
import { Icon } from './Icon'
import { Sheet, useToast } from './kit'

const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e.trim())

/**
 * Sign in to place real orders (saved in the database and seen live by the shop and its
 * rider). Two ways: email and password, or a phone number with a code sent by SMS.
 * Shop owners and riders use the phone number their shop or rider profile was registered with.
 */
export function SignInSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [way, setWay] = useState<'email' | 'phone'>('email')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState(store.profile.phone)
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'start' | 'code'>('start')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const close = () => {
    setStep('start')
    setCode('')
    setPassword('')
    setError('')
    onClose()
  }
  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const done = () => {
    toast('Signed in. Your orders are now real', 'check')
    close()
  }
  const emailGo = () =>
    run(async () => {
      if (mode === 'in') await live.signInEmail(email, password)
      else await live.signUpEmail(email, password)
      done()
    })
  const send = () =>
    run(async () => {
      await live.sendCode(phone)
      setStep('code')
    })
  const verify = () =>
    run(async () => {
      await live.verifyCode(phone, code)
      done()
    })

  const title = step === 'code' ? 'Enter the code' : mode === 'up' && way === 'email' ? 'Create your account' : 'Sign in'
  return (
    <Sheet open={open} onClose={close} title={title}>
      {step === 'code' ? (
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
          <button className="text-btn" onClick={() => setStep('start')}>
            Use another number
          </button>
        </div>
      ) : way === 'email' ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy && validEmail(email) && password.length >= 6) emailGo()
          }}
        >
          <p className="sheet-text">
            {mode === 'in' ? 'After you sign in, orders go to the real shop and its rider.' : 'One account for ordering. It takes a few seconds.'}
          </p>
          <label className="field">
            <span>Email</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" inputMode="email" autoComplete="email" />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              type="password"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy || !validEmail(email) || password.length < 6}>
            <Icon name="shield" size={18} /> {busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setMode(mode === 'in' ? 'up' : 'in')
              setError('')
            }}
          >
            {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setWay('phone')
              setError('')
            }}
          >
            Use a phone number instead
          </button>
        </form>
      ) : (
        <div className="form">
          <p className="sheet-text">We'll send a 6-digit code by SMS. Shop owners and riders sign in this way.</p>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" inputMode="tel" autoComplete="tel" />
            {phone.length >= 10 && !validPhone(phone) && <small className="error">Use a number like 0712 345 678</small>}
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !validPhone(phone)} onClick={send}>
            <Icon name="message" size={18} /> {busy ? 'Sending…' : 'Send code'}
          </button>
          <button
            className="text-btn"
            onClick={() => {
              setWay('email')
              setError('')
            }}
          >
            Use email instead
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
          Signed in · {store.user.phone || store.user.email}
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
          Sign in or create an account
          <small>For real orders. Without it you see the demo</small>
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
