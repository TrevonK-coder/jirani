import { useCallback, useEffect, useRef, useState } from 'react'

// The phone's back button (or gesture) closes the top thing on screen: a sheet, then a screen,
// then the side of the app you are in. Everything that can be closed is a layer in one list, and
// each layer has one step in the browser's history. Closing something with a tap only takes it off
// the list; its leftover history step is reused by the next layer or skipped by the next back press.
type Layer = { close: () => void }
const layers: Layer[] = []
const here = () => (history.state as { jirani?: number } | null)?.jirani ?? 0

/** Something opened that "back" should close. Returns the function that takes it off again. */
export function openLayer(close: () => void) {
  const layer = { close }
  layers.push(layer)
  try {
    if (here() < layers.length) history.pushState({ jirani: layers.length }, '')
  } catch {
    /* sandboxed frames may refuse; closing with a tap still works */
  }
  return () => {
    const i = layers.indexOf(layer)
    if (i >= 0) layers.splice(i, 1)
  }
}

if (typeof window !== 'undefined')
  window.addEventListener('popstate', () => {
    const at = here()
    if (at >= layers.length) {
      // A leftover step of something already closed: go on to the step that does something.
      const to = Math.max(0, layers.length - 1)
      if (at > to) history.go(to - at)
      return
    }
    while (layers.length > at) layers.pop()!.close()
  })

/** While `on`, the back button calls `close` instead of leaving the screen underneath. */
export function useBackCloses(on: boolean, close: () => void) {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => (on ? openLayer(() => latest.current()) : undefined), [on])
}

/** A small stack of screens: push() opens one, back() or the phone's back button closes it. */
export function useStackNav<T>(root: T) {
  const [stack, setStack] = useState<T[]>([root])
  const off = useRef<(() => void)[]>([]) // one per screen above the root

  const drop = useCallback((all = false) => {
    const gone = off.current.splice(all ? 0 : Math.max(0, off.current.length - 1))
    gone.forEach((f) => f())
  }, [])
  const add = useCallback(() => {
    off.current.push(
      openLayer(() => {
        off.current.pop()
        setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))
      }),
    )
  }, [])
  useEffect(() => () => drop(true), [drop])

  const push = useCallback(
    (screen: T) => {
      add()
      setStack((s) => [...s, screen])
      window.scrollTo(0, 0)
    },
    [add],
  )

  const back = useCallback(() => {
    if (!off.current.length) return
    drop()
    setStack((s) => s.slice(0, -1))
  }, [drop])

  /** Replace the whole stack (e.g. jump to order tracking after checkout). */
  const reset = useCallback(
    (...screens: T[]) => {
      drop(true)
      for (let i = 1; i < screens.length; i++) add()
      setStack(screens.length ? screens : [root])
      window.scrollTo(0, 0)
    },
    [root, drop, add],
  )

  return { screen: stack[stack.length - 1], depth: stack.length, push, back, reset }
}
