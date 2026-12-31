// Pictures of the till screens in a real Chrome at phone size, on the stand-in server with the real rules.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { chromium } from 'playwright-core'
import { startServer } from './phones/server.mjs'
const OUT = 'e2e/shots/'
fs.mkdirSync(OUT, { recursive: true })
const notes = []
const say = (t) => { notes.push(t); console.log(t); fs.writeFileSync(OUT + 'notes.txt', notes.join('\n') + '\n') }
setTimeout(() => { say('STOPPED: too long'); process.exit(0) }, 200000)
const sql = (db, ...a) => execFileSync('psql', ['-qX', '-v', 'ON_ERROR_STOP=1', '-d', db, ...a])
sql('postgres', '-c', 'create database look')
sql('look', '-f', 'supabase/tests/stub.sql')
for (const f of fs.readdirSync('supabase/migrations').sort()) sql('look', '-f', 'supabase/migrations/' + f)
const server = await startServer('look', 5599)
const q = async (s, v) => (await server.pool.query(s, v)).rows
const session = async (email) => {
  await q('insert into auth.users (email) values ($1)', [email])
  return (await fetch('http://127.0.0.1:5599/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email }) })).json()
}
const S = { owner: await session('owner@example.com'), cust: await session('cust@example.com'), rider: await session('rider@example.com') }
const [{ id: shop }] = await q(`insert into shops (slug, owner_id, owner_name, name, category, plan, estate, phone, is_open, lat, lng, hours) values ('s-1', $1, 'Test Owner', 'Test Duka', 'general', 'commission', 'Pioneer', '0700000001', true, 0.507, 35.27, '7am – 8pm') returning id`, [S.owner.user.id])
await q(`insert into items (shop_id, name, unit, emoji, price_minor) values ($1, 'Maize flour', '2kg', '🌽', 18500)`, [shop])
await q(`insert into riders (kind, shop_id, name, phone, profile_id, online) values ('shop', $1, 'Test Rider', '0700000002', $2, true)`, [shop, S.rider.user.id])
const b = await chromium.launch({ channel: 'chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const phone = async (who, role, more = {}) => {
  const c = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] })
  await c.addInitScript(([s, r, m]) => {
    if (localStorage.length) return
    localStorage.setItem('sb-127-auth-token', JSON.stringify(s)); localStorage.setItem('jirani-role', r)
    for (const [k, v] of Object.entries(m)) localStorage.setItem(k, JSON.stringify(v))
  }, [S[who], role, more])
  const p = await c.newPage()
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => say(`PAGE ERROR ${who}: ${e.message}`))
  await p.goto('http://127.0.0.1:4173/')
  return p
}
let n = 0
const shot = async (p, name, at) => {
  await p.waitForTimeout(3000) // toasts and slides
  if (at) await p.locator(at).first().scrollIntoViewIfNeeded()
  const wide = await p.evaluate(() => [...document.querySelectorAll('button, input, b, p, small, a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.chips, .map-frame, .maplibregl-map') }).map((e) => e.textContent.slice(0, 40)))
  if (wide.length) say(`CUT OFF on ${name}: ${wide.join(' | ')}`)
  await p.screenshot({ path: `${OUT}${String(++n).padStart(2, '0')}-${name}.png` })
}
const again = (p) => p.evaluate(() => window.dispatchEvent(new Event('online')))
try {
  const m = await phone('owner', 'shop')
  await m.getByText('Add your M-Pesa till number').first().waitFor()
  await shot(m, 'shop-add-till-card')
  await m.getByText('Add your M-Pesa till number').first().click()
  await m.getByLabel('Till number (Buy Goods)').fill('00000')
  await m.getByLabel('Type it again').fill('00000')
  await shot(m, 'shop-type-till')
  await m.getByText('Save my till').first().click()
  await m.getByText('Till 00000').first().waitFor()
  const c = await phone('cust', 'customer', { 'jirani-real-v1': { basket: { shopId: null, qty: {} }, profile: { name: 'Test Customer', phone: '0700000003', estate: 'Pioneer', landmark: 'Blue gate next to the church' } } })
  const buy = async () => {
    await c.locator('.shop-card').first().click()
    await c.getByLabel('Add Maize flour').first().click()
    await c.getByText('View basket').first().click()
    await c.getByText('Go to checkout').first().click()
  }
  await buy()
  await shot(c, 'customer-checkout', '.pay-opt')
  await c.getByText('Place order').first().click()
  await c.getByText('Pay the shop to start').first().waitFor()
  await shot(c, 'customer-pay')
  await shot(c, 'customer-pay-lower', '.pay-box .hint-text')
  await c.getByLabel(/^Copy till number/).first().click()
  say('copied: ' + (await c.evaluate(() => navigator.clipboard.readText())))
  await again(m)
  await m.getByText('Not paid yet: KSh').first().waitFor()
  await shot(m, 'shop-not-paid', '.check-pay')
  await c.getByLabel(/M-Pesa code/).fill('TEST0000001 Confirmed. TST1234567')
  await c.getByText('I have paid').first().click()
  await c.getByText('is checking your payment', { exact: false }).first().waitFor()
  await shot(c, 'customer-checking')
  await again(m)
  await m.getByText('Look in your M-Pesa').first().waitFor()
  await shot(m, 'shop-check-money', '.m-actions')
  await m.getByText('Not there, or wrong amount').first().click()
  await again(c)
  await c.getByText("can't find").first().waitFor()
  await shot(c, 'customer-not-found')
  await c.getByLabel(/M-Pesa code/).fill('TST1234568')
  await c.getByText('Ask the shop to look again').first().click()
  await m.waitForTimeout(800)
  await again(m)
  await m.getByText('is there. Accept').first().click()
  await m.locator('.rider-chip').first().click()
  await m.getByText('You pay Test Rider').first().waitFor()
  await shot(m, 'shop-pays-rider', '.collect')
  await again(c)
  await c.getByText('Paid KSh').first().waitFor()
  await shot(c, 'customer-paid', '.pay-card')
  const r = await phone('rider', 'rider')
  await r.getByText('Already paid. Collect nothing').first().waitFor()
  await shot(r, 'rider-already-paid', '.job-actions')
  await r.getByText("I've picked it up").first().click()
  await r.getByText('Mark as delivered').first().click()
  await r.getByText('Completed today').first().waitFor()
  await again(m)
  await m.getByText('Riders', { exact: true }).first().click()
  await shot(m, 'shop-rider-today')
  await c.goto('http://127.0.0.1:4173/')
  await buy()
  await c.getByText('Place order').first().click()
  await c.getByLabel(/M-Pesa code/).fill('TST1234569')
  await c.getByText('I have paid').first().click()
  await c.getByText('Cancel order').first().click()
  await shot(c, 'customer-cancel')
  await c.getByText('Yes, cancel').first().click()
  await c.getByText('back').first().waitFor()
  await shot(c, 'customer-money-back')
  await m.getByText('Orders', { exact: true }).first().click()
  await again(m)
  await m.getByText('Cancelled: did').first().waitFor()
  await shot(m, 'shop-money-back')
  await m.getByLabel('Shop details').first().click()
  await shot(m, 'shop-details')
  say('DONE')
} catch (e) { say('STOPPED: ' + e.message.split('\n').slice(0, 3).join(' ')) }
process.exit(0)
