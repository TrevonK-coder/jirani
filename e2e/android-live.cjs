// Proves on a virtual phone that the Android app follows the live site:
//   OLD_APK is the last file with the screens packed inside, NEW_APK is the one that opens the live site.
// It installs NEW over OLD, checks nothing on the phone is lost, that the live version shows, and that
// a dropped connection gives a clear page with Try again. It creates no accounts, shops or orders.
const { _android } = require('playwright')
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const PKG = 'tech.gladtobuild.jirani'
const LIVE = 'https://jirani.gladtobuild.tech/'
const OUT = path.join(__dirname, 'shots')
fs.mkdirSync(OUT, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const adb = (c) => (console.log('adb ' + c), execSync('adb ' + c, { timeout: 120000, encoding: 'utf8' }).trim())
const within = (ms, what, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Timed out: ' + what)), ms))])
let bad = 0
const check = (name, ok, info = '') => (ok || bad++, console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`))
let n = 0
const shot = (name) => {
  try { execSync(`adb exec-out screencap -p > "${path.join(OUT, `live-${++n}-${name}.png`)}"`, { timeout: 60000 }) } catch { /* not a failure */ }
}
setTimeout(() => (console.error('FAILED: over 9 minutes'), process.exit(1)), 540000).unref()
;(async () => {
  const [device] = await within(60000, 'find device', _android.devices())
  const errors = []
  const start = async () => {
    adb(`shell am start -W -n ${PKG}/.MainActivity`)
    await sleep(6000)
    const w = await within(90000, 'WebView', device.webView({ pkg: PKG }))
    const p = await within(60000, 'page', w.page())
    p.setDefaultTimeout(60000)
    p.on('pageerror', (e) => errors.push(e.message))
    return p
  }
  const stop = async () => {
    adb('shell input keyevent KEYCODE_HOME') // lets the WebView save its storage, like a real phone
    await sleep(5000)
    adb(`shell am force-stop ${PKG}`)
    await sleep(1500)
  }
  const bundle = (p) => p.evaluate(() => document.querySelector('script[type=module]')?.src || '')
  const live = async () => LIVE + /assets\/main-[^"]+\.js/.exec(await (await fetch(LIVE, { cache: 'no-store' })).text())[0]

  adb(`install -r "${process.env.OLD_APK}"`)
  let p = await start()
  await p.waitForSelector('.role')
  const oldBundle = await bundle(p)
  await p.evaluate(() => (localStorage.setItem('jirani-role', 'shop'), localStorage.setItem('e2e-kept', 'yes')))
  await stop()

  adb(`install -r "${process.env.NEW_APK}"`)
  check('the new file installs over the old one', true)
  p = await start()
  await p.waitForFunction(() => document.body.textContent.includes('Sell to your whole estate'))
  shot('after-update')
  check('what was saved on the phone is still there', (await p.evaluate(() => localStorage.getItem('e2e-kept'))) === 'yes')
  check('same address inside the app, so sign-ins are kept', (await p.evaluate(() => location.origin)) === 'https://localhost')
  const now = await bundle(p)
  check('the app shows the live version', now === (await live()), `${oldBundle} -> ${now}`)
  const auth = await p.evaluate(async () => {
    const r = await fetch('https://kupjwgpyhmosujuugsoj.supabase.co/auth/v1/health', { headers: { apikey: 'sb_publishable_w6GW_ckeKkgOBKtWfIasFA_6SydNmR5' } })
    return r.status
  })
  check('the sign-in service answers from inside the app', auth === 200, String(auth))
  await p.getByRole('button', { name: /sign in/i }).click({ noWaitAfter: true })
  await p.waitForSelector('input[type=password]')
  shot('sign-in')
  check('the sign-in form opens', true)
  await p.evaluate(() => localStorage.removeItem('jirani-role'))
  await stop()

  p = await start()
  await p.waitForSelector('.role')
  shot('welcome')
  await p.getByRole('button', { name: /^Demo/ }).click({ noWaitAfter: true })
  await p.waitForSelector('.demo-bar')
  await p.locator('.role-customer').click({ noWaitAfter: true })
  await p.waitForSelector('.shop-card')
  await p.waitForFunction(() => [...document.images].some((i) => i.naturalWidth > 0))
  shot('demo-pictures')
  check('pictures load from the live site', true)
  await p.evaluate(() => (localStorage.removeItem('jirani-demo-role'), localStorage.removeItem('jirani-mode')))
  await stop()

  adb('shell svc wifi disable')
  adb('shell svc data disable')
  await sleep(4000)
  p = await start()
  await p.waitForFunction(() => document.body.innerText.includes('No connection'))
  shot('offline')
  check('offline: a clear page with Try again', await p.locator('#retry').isVisible())
  adb('shell svc wifi enable')
  adb('shell svc data enable')
  await sleep(12000)
  if (await p.locator('#retry').isVisible().catch(() => false)) await p.locator('#retry').click({ noWaitAfter: true })
  await p.waitForSelector('#root > *')
  shot('back-online')
  check('back online: the app opens', true)
  check('no errors in the app', errors.length === 0, errors.join(' | ').slice(0, 300))
  console.log(bad ? `${bad} FAILED` : 'ALL ANDROID CHECKS PASSED')
  process.exit(bad ? 1 : 0)
})().catch((e) => {
  shot('failed')
  console.error('FAILED:', e.message)
  process.exit(1)
})
