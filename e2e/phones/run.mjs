// Several "phones" (each its own jsdom window and storage) run the real app against the
// real database rules. See README.md in this folder.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { JSDOM, VirtualConsole } from 'jsdom'
import { startServer } from './server.mjs'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const APP = fs.readFileSync(here('./.build/app.js'), 'utf8')
const DB = `jirani_phones_${process.pid}`
const psql = (db, ...a) => execFileSync('psql', ['-qX', '-v', 'ON_ERROR_STOP=1', '-d', db, ...a], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let passed = 0
const errors = []
const check = (name, ok, info = '') => {
  if (!ok) throw new Error(`FAIL ${name} ${info}`)
  passed++
  console.log('pass', name)
}

class Phone {
  constructor(name, storage = {}) {
    this.name = name
    this.calls = []
    this.boot(storage)
  }
  boot(storage) {
    const vc = new VirtualConsole()
    vc.on('jsdomError', (e) => /not implemented/i.test(e.message) || errors.push(`${this.name}: ${e.message} ${e.cause?.stack ?? ''}`))
    vc.on('error', (...a) => errors.push(`${this.name}: ${a.join(' ').slice(0, 400)}`))
    this.dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc })
    const w = (this.w = this.dom.window)
    for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    w.scrollTo = () => {}
    w.fetch = (u, o) => {
      const url = String(u?.url ?? u)
      if (!url.startsWith('http://127.0.0.1')) return Promise.reject(new TypeError('Failed to fetch')) // no outside services in the test
      this.calls.push(url)
      if (this.offline) return Promise.reject(new TypeError('Failed to fetch'))
      return fetch(u, o)
    }
    Object.assign(w, { Headers, Request, Response, TextEncoder, TextDecoder, structuredClone, AbortController })
    w.WebSocket = class {
      constructor() {
        setTimeout(() => this.onclose?.({ code: 1000 }), 0)
      }
      close() {}
      send() {}
    }
    w.eval(APP)
  }
  storage() {
    return Object.fromEntries(Object.entries(this.w.localStorage))
  }
  /** Close and open the app again on the same phone. */
  reopen() {
    const s = this.storage()
    this.w.close()
    this.boot(s)
  }
  text() {
    return this.w.document.body.textContent
  }
  async see(t, ms = 6000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (t instanceof RegExp ? t.test(this.text()) : this.text().includes(t)) return
      await sleep(25)
    }
    throw new Error(`${this.name}: never saw "${t}". Screen: ${this.text().slice(0, 900)}`)
  }
  find(t) {
    const d = this.w.document
    const all = [...d.querySelectorAll('button, a')].filter((b) => !b.disabled)
    const label = (b) => b.getAttribute('aria-label') ?? ''
    return all.find((b) => b.textContent.trim() === t || label(b) === t) ?? all.find((b) => b.textContent.includes(t) || label(b).includes(t))
  }
  async tap(t, ms = 6000) {
    const end = Date.now() + ms
    while (Date.now() < end) {
      const b = this.find(t)
      if (b) {
        b.click()
        await sleep(40)
        return
      }
      await sleep(25)
    }
    throw new Error(`${this.name}: no button "${t}". Screen: ${this.text().slice(0, 900)}`)
  }
  async type(label, v) {
    const end = Date.now() + 5000
    while (Date.now() < end) {
      const l = [...this.w.document.querySelectorAll('label.field')].find((x) => x.querySelector('span')?.textContent.includes(label))
      const i = l?.querySelector('input, textarea')
      if (i) {
        const proto = i.tagName === 'TEXTAREA' ? this.w.HTMLTextAreaElement : this.w.HTMLInputElement
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(i, v)
        i.dispatchEvent(new this.w.Event('input', { bubbles: true }))
        await sleep(15)
        return
      }
      await sleep(25)
    }
    throw new Error(`${this.name}: no field "${label}". Screen: ${this.text().slice(0, 500)}`)
  }
  /** What realtime does on a real phone: something changed, look again. */
  async refresh() {
    this.w.dispatchEvent(new this.w.Event('online'))
    await sleep(250)
  }
  async signUp(email) {
    await this.type('Email', email)
    await this.type('Password', 'not-a-real-one')
    await this.tap('Create account')
  }
  async address() {
    await this.type('Landmark', 'Blue gate next to the church')
    await this.tap('Save address')
  }
}

const made_up = /Wanjiku|Baraka|Chebet|Kimani|Akinyi|Kiprop|Otieno|Kiptoo|Wekesa|DEMO/

psql('postgres', '-c', `create database ${DB}`)
let server
try {
  psql(DB, '-f', here('../../supabase/tests/stub.sql'))
  for (const f of fs.readdirSync(here('../../supabase/migrations')).sort()) psql(DB, '-f', here('../../supabase/migrations/' + f))
  server = await startServer(DB, 5599)
  const q = async (sql, v) => (await server.pool.query(sql, v)).rows

  // ---------- 1. The client's own path: an old account and an old phone ----------
  // They signed up before this version, ordered from a demo shop, and have the old demo on the phone.
  await q(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'old-account@example.com')`)
  await q('alter table orders disable trigger orders_no_demo')
  await q(`insert into orders (code, idempotency_key, shop_id, customer_id, shop_plan, customer_name, customer_phone, estate, landmark, lat, lng, subtotal_minor, delivery_fee_minor, payment, payment_status, status)
           select 'JR-00001', 'old-order-1', id, '00000000-0000-0000-0000-0000000000aa', 'pass', 'Old', '0712345678', 'Pioneer', 'gate', 0.5, 35.27, 2000, 5000, 'cash', 'cash_due', 'cancelled' from shops where slug = 'shop-wanjiku'`)
  await q('alter table orders enable trigger orders_no_demo')
  const session = await (await fetch('http://127.0.0.1:5599/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: 'old-account@example.com' }) })).json()
  const oldShop = { id: 'shop-wanjiku', name: "Mama Wanjiku's Mboga", owner: 'Wanjiku', category: 'mboga', tagline: '', estate: 'Elgon View', lat: 0.48, lng: 35.27, phone: '0712000001', deliveryFee: 50, minOrder: 100, prepMins: 8, distanceKm: 1, hours: '7am', isOpen: true, plan: 'pass' }
  const first = new Phone('first visitor', { 'sb-127-auth-token': session, 'jirani-role': 'customer' })
  await first.see('No shops here yet')
  await first.tap('Open a shop')
  await first.see('Open your shop')
  check('"Open a shop" on the empty shop list goes straight to the shop form', first.text().includes('Create my shop'))
  const m = new Phone('merchant', {
    'sb-127-auth-token': session,
    'jirani-role': 'shop',
    'jirani-my-shop': 'shop-wanjiku',
    'jirani-demo-v4': { shops: [oldShop], items: [], riders: [], orders: [{ id: 'JR-9', shopId: 'shop-wanjiku', status: 'placed', lines: [], times: {}, createdAt: 1, updatedAt: 1 }], passes: [], ledger: [], basket: { shopId: 'shop-wanjiku', qty: { x: 1 } }, profile: { name: 'Test Merchant', phone: '0712345678', estate: 'Pioneer', landmark: 'Blue gate next to the church' } },
  })
  await m.see('Open your shop')
  check('old phone, still signed in: led straight to opening their own shop', !made_up.test(m.text()))
  await m.tap('Create my shop')
  await m.see('Fill in the parts marked in red')
  await m.type('Shop name', 'Test Duka')
  await m.tap('Duka')
  check('name and phone they typed before are kept', [...m.w.document.querySelectorAll('input')].some((i) => i.value === 'Test Merchant') && [...m.w.document.querySelectorAll('input')].some((i) => i.value === '0712345678'))
  await m.tap('Create my shop')
  await m.see('Step 1 of 2: add what you sell')
  await m.tap('Add my first item')
  await m.type('Name', 'Milk 500ml')
  await m.type('Price', '65')
  await m.tap('Add item')
  await m.see('Step 2 of 2: open your shop')
  await m.tap('Open my shop now')
  await m.see('Shop open')
  check('shop is open in the database', (await q('select is_open from shops where not demo'))[0].is_open)
  await m.reopen()
  await m.see('Test Duka')
  await m.see('No new orders')
  check('after closing and reopening the app, straight back in the shop', true)

  await m.tap('Back')
  await m.tap('Order to my door')
  await m.see('All shops near you')
  check('customer side shows only the real shop', m.text().includes('Test Duka') && !made_up.test(m.text()))
  await m.tap('Test Duka')
  await m.tap('Add Milk 500ml')
  await m.tap('View basket')
  await m.tap('checkout')
  await m.see('Cash only for now')
  await m.tap('Place order')
  await m.see('Waiting for the shop')
  const code1 = (await q("select code from orders where status = 'placed'"))[0].code
  check('the same account placed a real order', !!code1)
  check('old demo-shop orders are not shown, and still in the database', !m.text().includes('JR-00001') && (await q("select 1 from orders where code = 'JR-00001'")).length === 1)

  await m.reopen()
  await m.tap('Account')
  await m.tap('Switch to shop')
  await m.tap('I run a shop')
  await m.see('Accept order')
  await m.tap('Accept order')
  await m.see('Accepted. Start packing!')
  await sleep(300)
  check('ACCEPT WORKS: accepted in the database', (await q('select status from orders where code = $1', [code1]))[0].status === 'accepted')
  await m.tap('Active')
  await m.tap("I'll bring it myself")
  await sleep(200)
  await m.tap("I'm on my way")
  await sleep(200)
  await m.tap('Delivered, KSh')
  await sleep(300)
  const o1 = (await q('select status, payment_status from orders where code = $1', [code1]))[0]
  check('one person alone: delivered and paid', o1.status === 'delivered' && o1.payment_status === 'paid')
  await m.see('KSh 5 in fees to settle')
  check('the 7% fee shows from the real books', true)
  await m.tap('Done')
  await m.see(code1)

  // ---------- 2. Three people on three new phones ----------
  await m.tap('Riders')
  await m.tap('Add a rider')
  await m.type("Rider's name", 'Test Rider')
  await m.type('Phone number', '0722000999')
  await m.tap('Add rider')
  await m.see('Code for Test Rider')
  const code = m.w.document.querySelector('.join-code').textContent.trim()
  check('rider code shown, with a WhatsApp link', /^[0-9A-F]{4}-[0-9A-F]{4}$/.test(code) && m.w.document.querySelector('a[href^="https://wa.me/254722000999"]').href.includes(code))
  await m.tap('Close')

  const r = new Phone('rider')
  await r.see('Your neighbourhood shops')
  await r.tap("I'm a boda rider")
  await r.tap('Create an account')
  await r.signUp('new-rider@example.com')
  await r.see("Type your shop's code")
  await r.type('Code', '1111-1111')
  await r.tap('Join this shop')
  await r.see('That code is wrong or too old')
  await r.type('Code', code.toLowerCase())
  await r.tap('Join this shop')
  await r.see("You're online")
  check('rider joined with the code on their own account', r.text().includes('Test Duka') && !made_up.test(r.text()))

  const c = new Phone('customer')
  await c.tap('Order to my door')
  await c.tap('Test Duka')
  await c.tap('Add Milk 500ml')
  await c.tap('One more Milk')
  await c.tap('View basket')
  await c.tap('checkout')
  await c.address()
  await c.type('Name', 'Test Customer')
  await c.type('Phone number', '0733000111')
  await c.tap('Sign in and order')
  await c.signUp('new-customer@example.com')
  await c.see('Signed in')
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  check('new customer signs up in the middle of checkout and keeps the basket', (await q("select customer_name from orders where status = 'placed'"))[0].customer_name === 'Test Customer')

  await m.refresh()
  await m.tap('Orders')
  await m.tap('Accept order')
  await sleep(300)
  await m.tap('Active')
  await m.tap('Test Rider')
  await m.see('Waiting for rider to pick up')
  await c.refresh()
  await c.see('Test Rider')
  await r.refresh()
  await r.tap("I've picked it up")
  await sleep(200)
  await c.refresh()
  await c.see('On the way to you')
  await r.tap('Mark as delivered')
  await r.see('Completed today')
  await c.refresh()
  await c.see('Enjoy! Thank you for buying local')
  await m.refresh()
  check('three people: placed, accepted, picked up, delivered', (await q("select count(*)::int n from orders where status = 'delivered'"))[0].n === 2)

  // The merchant's own customer side must not list other people's orders.
  await m.tap('Back')
  await m.tap('Order to my door')
  await m.tap('Orders')
  await sleep(200)
  check("the merchant's own order list has only their own order", (m.text().match(/items · KSh/g) ?? []).length === 1, m.text().slice(0, 300))

  // ---------- 3. Cancel ----------
  await c.tap('Orders').catch(() => {})
  await c.reopen()
  await c.tap('Test Duka')
  await c.tap('Add Milk 500ml')
  await c.tap('View basket')
  await c.tap('checkout')
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  await c.tap('Cancel order')
  await c.tap('Yes, cancel')
  await sleep(300)
  check('customer cancels before the shop accepts', (await q("select count(*)::int n from orders where status = 'cancelled'"))[0].n === 2)

  // Customer cancels while the shop still shows the order: Accept says why.
  await c.reopen()
  await c.tap('Test Duka')
  await c.tap('Add Milk 500ml')
  await c.tap('View basket')
  await c.tap('checkout')
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  await m.tap('Account')
  await m.tap('Switch to shop')
  await m.tap('I run a shop')
  await m.refresh()
  await m.see('Accept order')
  await c.tap('Cancel order')
  await c.tap('Yes, cancel')
  await sleep(300)
  await m.tap('Accept order')
  await m.see('This order was cancelled')
  check('a refused Accept says why in plain words', true)

  // ---------- 4. Stranger, and a customer on the shop side ----------
  await c.reopen()
  await c.tap('Account')
  await c.tap('Switch to shop')
  await c.tap('I run a shop')
  await c.see('Open your shop')
  check('a customer never sees Accept on the shop side', !c.text().includes('Accept order') && !c.text().includes('Test Duka'))

  // ---------- 5. Closed shop, stock, prices ----------
  await m.tap('Items')
  await m.tap('Milk 500ml in stock').catch(async () => {
    m.w.document.querySelector('[aria-label="Milk 500ml in stock"]').click()
  })
  await sleep(300)
  check('sold out is saved in the database', (await q('select in_stock from items where name = $1', ['Milk 500ml']))[0].in_stock === false)
  m.w.document.querySelector('[aria-label="Shop open"]').click()
  await m.see('Shop closed. No new orders')
  check('closing is saved in the database', (await q('select is_open from shops where not demo'))[0].is_open === false)

  // ---------- 6. No connection ----------
  const off = new Phone('offline phone', { 'jirani-role': 'customer' })
  off.offline = true
  off.reopen()
  await off.see('No connection', 9000)
  check('offline: says so, and shows nothing made up', !made_up.test(off.text()))
  off.offline = false
  await off.tap('Try again')
  await off.see('Test Duka')

  // ---------- 7. Demo ----------
  const d = new Phone('demo phone')
  await d.see('Demo')
  await d.tap('Demo')
  await d.see('Nothing here is real')
  await sleep(200)
  d.calls.length = 0
  const before = JSON.stringify(await q('select (select count(*) from orders) o, (select count(*) from shops) s, (select count(*) from items) i, (select count(*) from riders) r'))
  await d.tap('Order to my door')
  await d.tap('Mama Wanjiku')
  await d.tap('Add Avocado')
  for (let i = 0; i < 6; i++) await d.tap('One more Avocado')
  await d.tap('View basket')
  await d.tap('checkout')
  await d.address()
  await d.type('Name', 'Demo Customer')
  await d.type('Phone number', '0733000111')
  await d.tap('Cash on delivery')
  await d.tap('Place order')
  await d.see('Waiting for the shop')
  await d.reopen()
  await d.see('Nothing here is real')
  await d.tap('Account')
  await d.tap('Switch to shop')
  await d.tap('I run a shop')
  await d.tap('Mama Wanjiku')
  await d.tap('Accept order')
  await d.tap('Active')
  await d.tap('Otieno')
  await d.see('Waiting for rider to pick up')
  await d.tap('Switch shop')
  await d.tap('Back')
  await d.tap("I'm a boda rider")
  await d.tap('Otieno')
  await d.tap("I've picked it up")
  await d.tap('Mark as delivered')
  await d.see('Completed today')
  await d.tap('Switch rider')
  await d.tap('Back')
  await d.tap('I run a shop')
  await d.tap('Open a new shop')
  await d.type('Shop name', 'My Demo Shop')
  await d.tap('Hardware')
  await d.type('Your name', 'Demo Owner')
  await d.type('Shop phone', '0733000111')
  await d.tap('Create my shop')
  await d.see('Step 1 of 2')
  const after = JSON.stringify(await q('select (select count(*) from orders) o, (select count(*) from shops) s, (select count(*) from items) i, (select count(*) from riders) r'))
  check('demo end to end, without one call to the database', before === after && d.calls.length === 0, d.calls.join(' '))
  await d.tap('Leave demo')
  await d.see('Your neighbourhood shops')
  check('leaving the demo leaves nothing made up behind', !made_up.test(d.text()))
  await d.tap('Order to my door')
  await d.see('Test Duka')
  check('real side after the demo: only the real shop', !made_up.test(d.text()))

  check('no errors on any phone', errors.length === 0, errors.join('\n'))
  console.log(`\nALL ${passed} PHONE CHECKS PASSED`)
  console.log('Refused by the database during the run:', [...new Set(server.log)])
} catch (e) {
  console.error(e.message)
  if (errors.length) console.error('page errors:', errors.slice(0, 5))
  if (server) console.error('server log:', server.log.slice(-5))
  process.exitCode = 1
} finally {
  await server?.close()
  psql('postgres', '-c', `drop database if exists ${DB} with (force)`)
}
process.exit()
