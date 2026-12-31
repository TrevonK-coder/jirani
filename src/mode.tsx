import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import { RealStoreProvider } from './realStore'
import { DemoStoreProvider } from './store'

// Two separate sides of the app:
//   real: shops and orders from the database (what everyone opens)
//   demo: made-up shops on this phone, behind the Demo button, for showing people how it works
const MODE_KEY = 'jirani-mode'
type Mode = 'real' | 'demo'

const ModeCtx = createContext<{ mode: Mode; enterDemo: () => void; leaveDemo: () => void }>({ mode: 'real', enterDemo: () => {}, leaveDemo: () => {} })
export const useMode = () => useContext(ModeCtx)

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return localStorage.getItem(MODE_KEY) === 'demo' ? 'demo' : 'real'
    } catch {
      return 'real'
    }
  })
  const go = (m: Mode) => {
    try {
      if (m === 'demo') localStorage.setItem(MODE_KEY, m)
      else localStorage.removeItem(MODE_KEY)
    } catch {
      /* ignore */
    }
    setMode(m)
    window.scrollTo(0, 0)
  }
  const Store = mode === 'demo' ? DemoStoreProvider : RealStoreProvider
  return (
    <ModeCtx.Provider value={{ mode, enterDemo: () => go('demo'), leaveDemo: () => go('real') }}>
      {/* The key throws away every open screen when switching sides. */}
      <Store key={mode}>{children}</Store>
    </ModeCtx.Provider>
  )
}
