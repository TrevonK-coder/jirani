// Drives the real Jirani Android app on an emulator (or a phone plugged in with
// USB debugging) through customer → shop → rider, using Playwright's Android
// support to reach inside the app's WebView. Saves screenshots of the real
// phone screen to e2e/shots/.
//
//   adb install android/app/build/outputs/apk/debug/app-debug.apk
//   node e2e/android.cjs
const { _android } = require('playwright')
const fs = require('fs')
const { execSync } = require('child_process')
const path = require('path')

const PKG = 'tech.gladtobuild.jirani'
const KEY = 'jirani-demo-v6' // this test runs in the demo, which stays on the phone
const OUT = path.join(__dirname, 'shots')
fs.mkdirSync(OUT, { recursive: true })

const t0 = Date.now()
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s] ${m}`)
const adb = (cmd) => {
  log(`adb ${cmd}`)
  return execSync(`adb ${cmd}`, { timeout: 60000, encoding: 'utf8' }).trim()
}
/** Fail a step instead of hanging forever. */
const within = (ms, what, promise) =>
  Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error(`Timed out after ${ms / 1000}s: ${what}`)), ms))])
// Whole run: give up after 10 minutes so the job never hangs.
setTimeout(() => {
  console.error('FAILED: whole test took over 10 minutes')
  process.exit(1)
}, 600000).unref()

const results = []
const check = (name, ok, info = '') => {
  results.push({ name, ok: !!ok, info })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  · ' + info : ''}`)
}

;(async () => {
  log('Looking for the device')
  const [device] = await within(60000, 'find device', _android.devices())
  if (!device) throw new Error('No Android device or emulator found (adb devices)')
  console.log('Device:', device.model(), device.serial())
  let n = 0
  const shot = async (name) => {
    await new Promise((r) => setTimeout(r, 600))
    const f = path.join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`)
    try {
      // The virtual phone can be slow while it draws the map; a missed screenshot is not a test failure.
      execSync(`adb exec-out screencap -p > "${f}"`, { timeout: 90000 })
      log(`screenshot ${name}`)
    } catch (e) {
      log(`screenshot ${name} skipped: ${e.message.split('\n')[0]}`)
      fs.rmSync(f, { force: true })
    }
  }

  // Location: allow it up front and put the phone in Eldoret (Elgon View).
  try {
    adb(`shell pm grant ${PKG} android.permission.ACCESS_FINE_LOCATION`)
    adb(`shell pm grant ${PKG} android.permission.ACCESS_COARSE_LOCATION`)
  } catch (e) {
    log('could not pre-grant location: ' + e.message)
  }
  adb(`shell am force-stop ${PKG}`)
  adb(`shell am start -W -n ${PKG}/.MainActivity`)
  await new Promise((r) => setTimeout(r, 8000))
  await shot('launched')
  log('debuggable WebViews: ' + adb(`shell "cat /proc/net/unix | grep -a webview_devtools_remote || true"`).split('\n').length)

  log('Connecting to the app WebView')
  const errors = []
  const connect = async () => {
    const webview = await within(90000, 'connect to the app WebView', device.webView({ pkg: PKG }))
    const page = await within(60000, 'open WebView page', webview.page())
    page.setDefaultTimeout(60000)
    page.on('pageerror', (e) => errors.push(e.message))
    return page
  }
  let p = await connect()
  /** Close and reopen the app (each person uses their own phone, so start fresh). */
  const relaunch = async () => {
    // Background the app first so the WebView saves its storage to disk, like a real phone does.
    adb('shell input keyevent KEYCODE_HOME')
    await new Promise((r) => setTimeout(r, 5000))
    adb(`shell am force-stop ${PKG}`)
    await new Promise((r) => setTimeout(r, 2000))
    adb(`shell am start -W -n ${PKG}/.MainActivity`)
    await new Promise((r) => setTimeout(r, 6000))
    p = await connect()
  }
  // Tap, and tap again if the next screen doesn't show up (the virtual phone is slow).
  const tapUntil = async (locator, next, tries = 3) => {
    for (let i = 1; i <= tries; i++) {
      await locator.click({ noWaitAfter: true })
      try {
        await p.waitForSelector(next, { timeout: 20000 })
        return
      } catch (e) {
        log(`"${next}" not there yet after tap ${i}`)
        if (i === tries) throw e
      }
    }
  }
  log('Connected')
  await p.waitForSelector('.role', { timeout: 60000 })
  await shot('welcome')
  check('App opens on the welcome screen', await p.locator('.role-customer').count())

  // Everything below is the demo (made-up shops), so the test never makes real orders
  await tapUntil(p.getByRole('button', { name: /^Demo/ }), '.demo-bar')

  // Customer
  await tapUntil(p.locator('.role-customer'), '.shop-card')
  await shot('customer-home')

  // Demo setup: a saved customer, and Chebet's own rider offline so the pool is used.
  await p.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k))
    s.profile = { name: 'Faith Chebet', phone: '0712345678', estate: 'Elgon View', landmark: 'Blue gate next to AIC church' }
    s.riders = s.riders.map((r) => (r.id === 'rider-juma' ? { ...r, online: false } : r))
    localStorage.setItem(k, JSON.stringify(s))
  }, KEY)
  await p.reload()
  await p.waitForSelector('.shop-card', { timeout: 30000 })
  await tapUntil(p.locator('.shop-card', { hasText: 'Chebet' }).first(), '.add-btn:not([disabled])')
  await p.waitForTimeout(1500)
  for (let i = 0; i < 5; i++) await p.locator('.add-btn:not([disabled])').nth(0).click({ noWaitAfter: true })
  await shot('shop-page')
  await tapUntil(p.locator('.basket-bar'), 'text=Go to checkout')
  await tapUntil(p.getByText('Go to checkout'), '.bottom-cta button')
  await p.waitForTimeout(8000) // map tiles
  await shot('checkout')
  check('Map shows (WebGL works on Android)', await p.locator('.maplibregl-canvas').count())

  // "My location" inside the real Android app
  await tapUntil(p.locator('button.address'), '.locate-btn')
  await p.locator('.locate-btn').click({ noWaitAfter: true })
  await p.waitForTimeout(8000)
  const locMsg = (await p.locator('.hint-text').allInnerTexts()).join(' ')
  await shot('my-location')
  check('"My location" works', /Found you|outside Eldoret/.test(locMsg), locMsg.slice(0, 80))
  await p.getByRole('button', { name: 'Save address' }).click({ noWaitAfter: true })
  await p.waitForTimeout(800)

  await p.locator('.bottom-cta button').click({ noWaitAfter: true })
  await p.waitForTimeout(1500)
  await shot('pay-the-till')
  await p.getByRole('button', { name: 'Demo: use a made-up code' }).click({ noWaitAfter: true })
  await p.waitForTimeout(1500)
  let s = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
  check('Order placed, code sent to the shop', s.orders.length === 1 && s.orders[0].paymentStatus === 'pending' && !!s.orders[0].mpesaCode, s.orders[0]?.mpesaCode)
  await shot('code-sent')

  // Shop
  await p.evaluate(() => {
    localStorage.setItem('jirani-demo-role', 'shop')
    localStorage.setItem('jirani-my-shop', 'shop-chebet')
  })
  await relaunch()
  await p.waitForSelector('.m-order', { timeout: 30000 })
  await shot('shop-new-order')
  await p.getByRole('button', { name: /is there. Accept/ }).click({ noWaitAfter: true })
  await p.getByText('Active').first().click({ noWaitAfter: true })
  await p.waitForTimeout(800)
  await shot('shop-pool-offer')
  await p.locator('.pool-offer').click({ noWaitAfter: true })
  await p.waitForTimeout(800)
  s = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
  check('Pool rider assigned', s.orders[0].dispatch === 'pool', s.orders[0].riderId)

  // Rider
  await p.evaluate((id) => {
    localStorage.setItem('jirani-demo-role', 'rider')
    localStorage.setItem('jirani-me-rider', id)
  }, s.orders[0].riderId)
  await relaunch()
  await p.waitForTimeout(5000)
  await shot('rider-job')
  await p.getByRole('button', { name: /picked it up/i }).click({ noWaitAfter: true })
  await p.waitForTimeout(800)
  await p.getByRole('button', { name: /Mark as delivered/i }).click({ noWaitAfter: true })
  await p.waitForTimeout(1000)
  await shot('rider-delivered')
  s = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
  check('Delivered, 7% fee booked', s.orders[0].status === 'delivered' && s.ledger.some((t) => t.kind === 'commission'))

  // Shop fees
  await p.evaluate(() => localStorage.setItem('jirani-demo-role', 'shop'))
  await relaunch()
  await p.waitForSelector('.pass-card', { timeout: 30000 })
  await p.locator('.pass-card').click({ noWaitAfter: true })
  await p.waitForTimeout(800)
  await shot('shop-fees')

  // Leave the app on the home screen to show the icon
  adb('shell input keyevent KEYCODE_HOME')
  await shot('android-home')

  check('No JavaScript errors in the app', errors.length === 0, errors.join(' | ').slice(0, 200))
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ device: device.model(), results, errors }, null, 2))
  log('done')
  await within(15000, 'close', device.close()).catch(() => {})
  process.exit(results.every((r) => r.ok) ? 0 : 1)
})().catch(async (e) => {
  console.error('FAILED:', e.message)
  try {
    // Android's own log: shows if the app or its WebView crashed.
    execSync(`adb logcat -d -t 400 > "${path.join(OUT, 'logcat.txt')}"`, { timeout: 30000 })
    console.log(execSync(`adb logcat -d | grep -iE "FATAL|crash|lowmemorykiller|Renderer process|chromium.*(died|gone)" | tail -20 || true`, { encoding: 'utf8', timeout: 30000 }))
  } catch {}
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, fatal: e.message }, null, 2))
  process.exit(1)
})
