// Keeps an open app current: when a new version is live, load it the next time the person comes back
// to the app. It never interrupts someone who is typing.

/** This version's own file, like main-AbC123.js. */
const MINE = document.querySelector<HTMLScriptElement>('script[type=module][src*="/main-"]')?.src.split('/').pop() ?? ''
const GAP = 60_000
let last = Date.now()

async function check() {
  if (Date.now() - last < GAP) return
  last = Date.now()
  try {
    const r = await fetch(new URL('./', document.baseURI), { cache: 'no-store' })
    const html = await r.text()
    if (!r.ok || !html.includes('id="root"') || html.includes(MINE)) return
    if (document.visibilityState === 'visible' && !document.querySelector('input, textarea, select')) location.reload()
  } catch {
    /* offline: try again next time */
  }
}

export function keepUpdated() {
  if (!import.meta.env.PROD || !MINE.endsWith('.js')) return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
}
