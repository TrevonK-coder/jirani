import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * A tiny screen stack that cooperates with the phone's back button / gesture.
 * push() adds a history entry; the system back button pops one screen.
 */
export function useStackNav<T>(root: T) {
  const [stack, setStack] = useState<T[]>([root])
  const depth = useRef(1)
  depth.current = stack.length

  useEffect(() => {
    const onPop = () => {
      if (depth.current > 1) setStack((s) => s.slice(0, -1))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const push = useCallback((screen: T) => {
    try {
      history.pushState({ jirani: true }, '')
    } catch {
      /* sandboxed frames may refuse; in-app back still works */
    }
    setStack((s) => [...s, screen])
    window.scrollTo(0, 0)
  }, [])

  const back = useCallback(() => {
    if (depth.current <= 1) return
    const before = depth.current
    try {
      history.back() // popstate handler pops the screen
    } catch {
      /* fall through to the timer below */
    }
    // Some embedded browsers ignore history.back(); pop ourselves if nothing happened.
    setTimeout(() => {
      if (depth.current === before) setStack((s) => s.slice(0, -1))
    }, 250)
  }, [])

  /** Replace the whole stack (e.g. jump to order tracking after checkout). */
  const reset = useCallback((...screens: T[]) => {
    setStack(screens.length ? screens : [root])
    window.scrollTo(0, 0)
  }, [root])

  return { screen: stack[stack.length - 1], depth: stack.length, push, back, reset }
}
