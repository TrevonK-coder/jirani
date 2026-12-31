import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { useBackCloses } from './nav'

// ---------- Toasts ----------

interface ToastMsg {
  id: number
  text: string
  icon?: IconName
}
const ToastCtx = createContext<(text: string, icon?: IconName) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMsg[]>([])
  const show = useCallback((text: string, icon: IconName = 'check') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text, icon }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div className="toast" key={t.id}>
            {t.icon && <Icon name={t.icon} size={18} />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

// ---------- Layout pieces ----------

export function AppBar({
  title,
  subtitle,
  onBack,
  right,
  transparent,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  onBack?: () => void
  right?: ReactNode
  transparent?: boolean
}) {
  return (
    <header className={`appbar ${transparent ? 'appbar-clear' : ''}`}>
      {onBack && (
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <Icon name="back" />
        </button>
      )}
      <div className="appbar-title">
        {title && <h1>{title}</h1>}
        {subtitle && <p>{subtitle}</p>}
      </div>
      {right}
    </header>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useBackCloses(open, onClose)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        {title && (
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export function Stepper({ qty, onChange, compact, label }: { qty: number; onChange: (q: number) => void; compact?: boolean; label: string }) {
  return (
    <div className={`stepper ${compact ? 'stepper-sm' : ''}`} role="group" aria-label={`Quantity of ${label}`}>
      <button onClick={() => onChange(qty - 1)} aria-label={qty === 1 ? `Remove ${label}` : `One less ${label}`}>
        <Icon name={qty === 1 ? 'trash' : 'minus'} size={compact ? 16 : 18} />
      </button>
      <span aria-live="polite">{qty}</span>
      <button onClick={() => onChange(qty + 1)} aria-label={`One more ${label}`}>
        <Icon name="plus" size={compact ? 16 : 18} />
      </button>
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={onChange}>
      <span />
    </button>
  )
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={28} />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Opens a phone dialer; also shows the number, because some embedded browsers block tel: links. */
export function CallLink({ phone, label = 'Call', variant = 'soft' }: { phone: string; label?: string; variant?: 'soft' | 'round' }) {
  if (variant === 'round')
    return (
      <a className="round-btn" href={`tel:${phone}`} aria-label={`${label} ${phone}`} title={phone}>
        <Icon name="phone" size={20} />
      </a>
    )
  return (
    <a className="btn btn-soft" href={`tel:${phone}`}>
      <Icon name="phone" size={18} /> {label}
    </a>
  )
}

/** Animates a number when it changes (used for totals and stats). */
export function useFlash(value: unknown) {
  const [flash, setFlash] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setFlash(true)
    const t = setTimeout(() => setFlash(false), 350)
    return () => clearTimeout(t)
  }, [value])
  return flash
}
