import { useEffect, useState } from 'react'
import * as live from '../lib/live'
import { useStore, validPhone } from '../store'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { AppBar, Empty, Sheet, useToast } from './kit'

// Codes by SMS need a sender set up in Supabase first (docs/BACKEND.md). Until then the choice is hidden.
const PHONE_SIGN_IN = false

const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e.trim())

/**
 * One account for everything: ordering, running a shop, riding. Two ways in: email and
 * password, or a phone number with a code sent by SMS (once SMS is switched on).
 */
export function SignInSheet({ open, onClose, start = 'in' }: { open: boolean; onClose: () => void; start?: 'in' | 'up' }) {
  const store = useStore()
  const toast = useToast()
  const [way, setWay] = useState<'email' | 'phone'>('email')
  const [mode, setMode] = useState<'in' | 'up'>(start)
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
    toast('Signed in', 'check')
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
            One account to order, run your shop or ride.{mode === 'up' ? ' It takes a few seconds.' : ''}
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
          {PHONE_SIGN_IN && (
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
          )}
        </form>
      ) : (
        <div className="form">
          <p className="sheet-text">We'll send a 6-digit code by SMS.</p>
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

/** One row for menus: sign in, or who is signed in with a sign-out button. */
export function SignInRow() {
  const store = useStore()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  if (store.user)
    return (
      <button
        onClick={async () => {
          await store.signOut()
          toast('Signed out', 'logout')
        }}
      >
        <Icon name="shield" />
        <span className="grow">
          Signed in · {store.user.phone || store.user.email}
          <small>Tap to sign out</small>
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
          <small>To order, run your shop or ride</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>
      <SignInSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** Full-screen "sign in first" for the shop and rider sides. */
export function SignInGate({ title, text, icon, hero = '', onBack, bar }: { title: string; text: string; icon: IconName; hero?: string; onBack: () => void; bar: string }) {
  const [open, setOpen] = useState<'in' | 'up' | null>(null)
  return (
    <div className="page login">
      <AppBar title={bar} onBack={onBack} />
      <div className={`login-hero ${hero}`}>
        <div className="login-icon">
          <Icon name={icon} size={30} />
        </div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="pad gate-actions">
        <button className="btn btn-primary btn-block btn-lg" onClick={() => setOpen('up')}>
          Create an account
        </button>
        <button className="btn btn-soft btn-block btn-lg" onClick={() => setOpen('in')}>
          I already have one: sign in
        </button>
      </div>
      {open && <SignInSheet key={open} open start={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Real side while shops load, or when there is no connection. */
export function Waiting() {
  const store = useStore()
  if (!store.offline)
    return (
      <div className="empty" role="status">
        <span className="spinner big" />
        <p>Loading…</p>
      </div>
    )
  return (
    <Empty
      icon="refresh"
      title="No connection"
      text="We could not reach Jirani. Check your internet and try again."
      action={
        <button className="btn btn-primary" onClick={store.retry}>
          Try again
        </button>
      }
    />
  )
}

/** The internet dropped while the app was in use: what is on screen may be old. */
export function OfflineBar() {
  const store = useStore()
  return (
    <div className="demo-bar offline-bar" role="status">
      <span>No connection. This may be out of date</span>
      <button onClick={store.retry}>Try again</button>
    </div>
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
