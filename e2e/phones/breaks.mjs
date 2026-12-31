// The ways real people break things: weak internet, wrong input, two phones at once, a shared phone.
// Every scenario runs even when another fails. Same set-up as run.mjs (see README.md).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { errors, Phone, sleep } from './phone.mjs'
import { startServer } from './server.mjs'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const DB = `jirani_breaks_${process.pid}`
const PORT = 5599
const psql = (db, ...a) => execFileSync('psql', ['-qX', '-v', 'ON_ERROR_STOP=1', '-d', db, ...a], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()
const only = process.argv[2] // part of a scenario's name, to run just that one
let passed = 0
const failed = []
const check = (name, ok, info = '') => {
  if (ok) {
    passed++
    console.log('pass', name)
  } else {
    failed.push(name)
    console.log('FAIL', name, String(info).slice(0, 500))
  }
}
const jobs = []
const scenario = (name, job) => {
  if (!only || name.includes(only)) jobs.push({ name, job })
}

psql('postgres', '-c', `create database ${DB}`)
psql(DB, '-f', here('../../supabase/tests/stub.sql'))
for (const f of fs.readdirSync(here('../../supabase/migrations')).sort()) psql(DB, '-f', here('../../supabase/migrations/' + f))
const server = await startServer(DB, PORT)
const q = async (sql, v) => (await server.pool.query(sql, v)).rows
const one = async (sql, v) => Object.values((await q(sql, v))[0] ?? {})[0]

/** A signed-in account and the storage its phone would have. */
const account = async (email, extra = {}) => {
  await q('insert into auth.users (email) values ($1) on conflict do nothing', [email])
  const s = await (await fetch(`http://127.0.0.1:${PORT}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email }) })).json()
  return { 'sb-127-auth-token': s, ...extra }
}
const uid = (email) => one('select id from auth.users where email = $1', [email])
/** An open shop with items, made straight in the database. */
const makeShop = async (email, name, items = [['Milk', 65]]) => {
  await account(email)
  const id = await one(
    `insert into shops (slug, owner_id, owner_name, name, category, plan, estate, phone, is_open, lat, lng, hours) values (gen_random_uuid()::text, $1, 'Test Owner', $2, 'general', 'commission', 'Pioneer', '0712345678', true, 0.507, 35.27, '7am') returning id`,
    [await uid(email), name],
  )
  for (const [n, p] of items) await q(`insert into items (shop_id, name, unit, price_minor) values ($1, $2, 'piece', $3)`, [id, n, p * 100])
  return id
}
const saved = { 'jirani-real-v1': { basket: { shopId: null, qty: {} }, profile: { name: 'Test Customer', phone: '0733000111', estate: 'Pioneer', landmark: 'Blue gate next to the church' } } }
const openShop = async (c, name) => {
  await c.see(name)
  for (let i = 0; i < 100; i++) {
    const card = [...c.w.document.querySelectorAll('.shop-card')].find((b) => b.textContent.includes(name))
    if (card) return card.click()
    await sleep(25)
  }
  throw new Error(`${c.name}: no shop card for ${name}`)
}
const toCheckout = async (c, shop, item = 'Milk') => {
  await openShop(c, shop)
  await c.tap(`Add ${item}`)
  await c.tap('View basket')
  await c.tap('Go to checkout')
  await c.see('Cash only for now')
}
const order = async (shopId, email) => {
  const item = await one('select id from items where shop_id = $1 limit 1', [shopId])
  const c = await server.pool.connect()
  try {
    await c.query('begin')
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: await uid(email) })])
    const r = await c.query(`select place_order($1, $2, 'cash', gen_random_uuid()::text, 'Test Customer', '0733000111', 'Pioneer', 'Blue gate', 0.5, 35.27) id`, [shopId, JSON.stringify([{ item_id: item, qty: 1 }])])
    await c.query('commit')
    return r.rows[0].id
  } finally {
    c.release()
  }
}
const status = (id) => one('select status from orders where id = $1', [id])

// ---------- Weak internet ----------
scenario('lost answer', async () => {
  await makeShop('m1@example.com', 'Lost Duka')
  const c = new Phone('customer', { ...(await account('c1@example.com')), ...saved, 'jirani-role': 'customer' })
  await toCheckout(c, 'Lost Duka')
  c.loseAnswers = /rpc\/place_order/
  await c.tap('Place order')
  await c.see('No connection')
  c.loseAnswers = undefined
  const n = () => one('select count(*)::int from orders where customer_id = $1', [uid1])
  const uid1 = await uid('c1@example.com')
  c.reopen() // they give up, close the app, and try again
  await c.see('Lost Duka')
  await sleep(400)
  const told = c.text().includes('did go through') || !c.find('View basket')
  if (c.find('View basket')) {
    await c.tap('View basket')
    await c.tap('Go to checkout')
    await c.tap('Place order')
    await c.see('Waiting for the shop')
  }
  check('lost answer, then reopening the app: one order, and they are told', (await n()) === 1 && told, `orders: ${await n()}`)
  // The answer gets lost, and they tap again straight away.
  if (c.find('Call Test Owner')) await c.tap('Back')
  await c.tap('Home')
  await toCheckout(c, 'Lost Duka')
  c.loseAnswers = /rpc\/place_order/
  await c.tap('Place order')
  await sleep(300)
  c.loseAnswers = undefined
  await c.tap('Place order').catch(() => {})
  await sleep(500)
  check('lost answer, then tapping again: still one order', (await n()) === 2, `orders: ${await n()}`)
  // Never got there, basket changed after that: a new, right order.
  await c.reopen()
  await toCheckout(c, 'Lost Duka')
  c.offline = true
  await c.tap('Place order')
  await sleep(300)
  c.offline = false
  await c.tap('Back')
  await c.tap('One more Milk')
  await c.tap('Go to checkout')
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  check('no internet, then a changed basket: the order has the new quantity', (await n()) === 3 && (await one('select max(qty) from order_lines l join orders o on o.id = l.order_id where o.customer_id = $1', [uid1])) === 2, `orders: ${await n()}`)
})

scenario('offline accept', async () => {
  const shop = await makeShop('m2@example.com', 'Offline Duka')
  await account('c2@example.com')
  const id = await order(shop, 'c2@example.com')
  const m = new Phone('merchant', { ...(await account('m2@example.com')), 'jirani-role': 'shop' })
  await m.see('Accept order')
  m.offline = true
  await m.tap('Accept order')
  await m.see('No connection')
  await sleep(300)
  check('offline accept: never says Accepted', !m.text().includes('Accepted. Start packing'), m.text().slice(0, 300))
  check('offline accept: the order is still new on the screen, as in the database', !!m.find('Accept order') && (await status(id)) === 'placed', m.text().slice(0, 400))
  check('offline: the shop screen says it may be out of date', /No connection.*(out of date|last)/.test(m.text().replace(/No connection\. Check your internet and try again/g, '')), m.text().slice(0, 300))
  m.offline = false
  await m.tap('Accept order')
  await m.see('Accepted. Start packing')
  await sleep(200)
  check('back online: accept works', (await status(id)) === 'accepted')
})

scenario('fast taps on slow internet', async () => {
  const shop = await makeShop('m3@example.com', 'Slow Duka')
  await account('c3@example.com')
  const id = await order(shop, 'c3@example.com')
  const m = new Phone('merchant', { ...(await account('m3@example.com')), 'jirani-role': 'shop' })
  await m.see('Accept order')
  let n = 0
  const real = m.w.fetch
  m.w.fetch = async (u, o) => {
    if (String(u?.url ?? u).includes('set_order_status') && n++ === 0) await sleep(700) // the first one is held up
    return real(u, o)
  }
  await m.tap('Accept order')
  await m.tap('Active')
  await m.tap("I'll bring it myself")
  await sleep(1600)
  check('fast taps on slow internet: both steps land, in order', (await status(id)) === 'assigned' && !m.text().includes('moved on'), await status(id))
})

scenario('no answer at all', async () => {
  await makeShop('m4@example.com', 'Silent Duka')
  const c = new Phone('customer', { ...(await account('c4@example.com')), ...saved, 'jirani-role': 'customer' })
  await toCheckout(c, 'Silent Duka')
  c.hang = /rpc\/place_order/
  await c.tap('Place order')
  await c.see('Sending')
  await c.see(/not answering|No connection/, 26000)
  check('no answer: checkout gives up and says so', !!c.find('Place order'))
})

scenario('slow first load', async () => {
  await makeShop('m5@example.com', 'New Duka')
  await account('c5@example.com')
  const c = new Phone('customer', { ...saved, 'jirani-role': 'customer' })
  await toCheckout(c, 'New Duka')
  await c.tap('Sign in and order')
  await c.tap('Already have an account')
  await c.type('Email', 'c5@example.com')
  await c.type('Password', 'not-a-real-one')
  c.slow = /rest\/v1\/(orders|riders|user_roles|ledger)/
  c.slowMs = 1500
  await c.tap('Sign in')
  await c.see('Signed in')
  await c.tap('Place order')
  let lost = false
  for (let i = 0; i < 120; i++) {
    lost ||= c.text().includes('Order not found')
    if (c.text().includes('Waiting for the shop')) break
    await sleep(50)
  }
  await c.see('Waiting for the shop')
  check('slow first load: a fresh order never shows as "not found"', !lost)
})

scenario('sign out offline', async () => {
  const c = new Phone('customer', { ...(await account('c6@example.com')), ...saved, 'jirani-role': 'customer' })
  await c.tap('Account')
  await c.see('Tap to sign out')
  c.offline = true
  await c.tap('Tap to sign out')
  await c.see('Signed out')
  c.offline = false
  c.reopen()
  await c.tap('Account')
  await sleep(500)
  check('signing out with no internet really signs out', !c.text().includes('Tap to sign out'))
  check('signing out clears the name, phone and address on a shared phone', !/Test Customer|0733000111|Blue gate/.test(c.text() + JSON.stringify(c.storage())), c.text().slice(0, 200))
})

// ---------- Wrong or empty input ----------
scenario('checkout mistakes', async () => {
  await makeShop('m7@example.com', 'Mistake Duka')
  const c = new Phone('customer', { ...(await account('c7@example.com')), 'jirani-role': 'customer' })
  let scrolled = 0
  c.w.Element.prototype.scrollIntoView = () => scrolled++
  await toCheckout(c, 'Mistake Duka')
  await c.type('Landmark', 'Gate')
  await c.tap('Save address')
  await sleep(100)
  if (c.find('Save address')) {
    check('checkout: a too short landmark says what is missing', /landmark|describe|say/i.test(c.text()) && !!c.w.document.querySelector('.sheet .error'))
  } else {
    await c.type('Name', 'Test Customer')
    await c.type('Phone number', '0733000111')
    await c.tap('Place order')
    await sleep(150)
    check('checkout: a too short landmark says what is missing', !!c.w.document.querySelector('.sheet .error'))
  }
  await c.type('Landmark', 'Blue gate next to the church')
  await c.tap('Save address')
  await c.type('Name', '')
  await c.type('Phone number', '12345')
  scrolled = 0
  await c.tap('Place order')
  await sleep(150)
  check('checkout: a mistake higher up the page is brought into view', scrolled > 0)
  await c.type('Name', 'x'.repeat(200))
  await c.type('Phone number', '0733 000 111')
  await c.type('Note', 'n'.repeat(500))
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  check('checkout: very long text is cut, not refused', (await one('select max(length(customer_name)) from orders where customer_id = $1', [await uid('c7@example.com')])) <= 80)
})

scenario('merchant mistakes', async () => {
  const shop = await makeShop('m8@example.com', 'Typo Duka')
  const m = new Phone('merchant', { ...(await account('m8@example.com')), 'jirani-role': 'shop' })
  await m.tap('Items')
  await m.tap('Add')
  await m.type('Name', 'Kales '.repeat(30))
  await m.type('Price', '99999999999999')
  await m.type('Per', 'bunch of the very biggest leaves from the farm')
  if (m.find('Add item')) await m.tap('Add item')
  await sleep(300)
  check('item with silly name and price: no database jargon', !/violates|constraint|bigint|relation/i.test(m.text()) && /price is too high/i.test(m.text()), m.text().slice(-300))
  if (m.find('Close')) await m.tap('Close')
  await m.tap('Shop details')
  await m.type('Delivery fee', '50000')
  if (m.find('Save')) await m.tap('Save')
  await sleep(300)
  check('huge delivery fee: plain words', !/violates|constraint|relation/i.test(m.text()) && (await one('select delivery_fee_minor from shops where id = $1', [shop])) <= 1000000, m.text().slice(-300))
  if (m.find('Close')) await m.tap('Close')
  // A typo in an item can be fixed, and an item can go.
  await q(`insert into items (shop_id, name, unit, price_minor) values ($1, 'Mlik', 'piece', 5000)`, [shop])
  await m.refresh()
  await m.see('Mlik')
  await m.tap('Edit Mlik')
  await m.type('Name', 'Milk 1L')
  await m.type('Price', '120')
  await m.tap('Save')
  await m.see('Milk 1L')
  await sleep(200)
  check('a wrong item name and price can be fixed', (await one(`select price_minor from items where shop_id = $1 and name = 'Milk 1L'`, [shop])) == 12000)
  await m.tap('Edit Milk 1L')
  await m.tap('Remove this item')
  await m.tap('Yes, remove')
  await sleep(400)
  check('an item can be removed', (await one(`select count(*)::int from items where shop_id = $1 and name = 'Milk 1L'`, [shop])) === 0)
})

scenario('sign-in mistakes', async () => {
  const p = new Phone('visitor', { 'jirani-role': 'shop' })
  await p.tap('I already have one')
  await p.type('Email', 'nobody@example.com')
  await p.type('Password', 'wrong-one')
  p.w.document.querySelector('.sheet form').dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }))
  await p.see('Wrong email or password')
  check('wrong password: plain words', true)
  check('no way in that is switched off', !p.text().includes('Use a phone number instead'))
})

scenario('sold out in basket', async () => {
  const shop = await makeShop('m9@example.com', 'Stock Duka', [['Milk', 65], ['Bread', 60]])
  const c = new Phone('customer', { ...(await account('c9@example.com')), ...saved, 'jirani-role': 'customer' })
  await c.tap('Stock Duka')
  await c.tap('Add Milk')
  await c.tap('Add Bread')
  await q(`update items set in_stock = false where shop_id = $1 and name = 'Milk'`, [shop])
  await c.refresh()
  await c.tap('View basket')
  await sleep(100)
  check('basket: a sold-out item is marked and can be taken out in one tap', /sold out|Imeisha/i.test(c.text()) && !c.find('Go to checkout'), c.text().slice(0, 400))
  await c.tap('Take out')
  await c.tap('Go to checkout')
  await q(`update items set price_minor = 7000 where shop_id = $1 and name = 'Bread'`, [shop])
  await c.tap('Place order')
  await c.see('Waiting for the shop')
  check('price went up while ordering: the customer is told the new total', /price changed/i.test(c.text()), c.text().slice(0, 300))
})

// ---------- Two people at once ----------
scenario('cancel meets accept', async () => {
  const shop = await makeShop('m10@example.com', 'Race Duka')
  await account('c10@example.com')
  const id = await order(shop, 'c10@example.com')
  const c = new Phone('customer', { ...(await account('c10@example.com')), ...saved, 'jirani-role': 'customer' })
  await c.tap('Orders')
  await c.see('Race Duka')
  c.w.document.querySelector('.order-row').click()
  await c.see('Cancel order')
  const m = new Phone('merchant', { ...(await account('m10@example.com')), 'jirani-role': 'shop' })
  await m.tap('Accept order')
  await sleep(300)
  await c.tap('Cancel order')
  await c.tap('Yes, cancel')
  await c.see('already started')
  check('cancel after accept: the customer is not told it was cancelled', !c.text().includes('Order cancelled') && (await status(id)) === 'accepted', c.text().slice(-200))
  const ids = []
  for (let i = 0; i < 12; i++) ids.push(await order(shop, 'c10@example.com').catch(() => null))
  const act = async (id, who, st) => {
    const cl = await server.pool.connect()
    try {
      await cl.query('begin')
      await cl.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: await uid(who) })])
      await cl.query('select set_order_status($1, $2)', [id, st])
      await cl.query('commit')
      return 1
    } catch {
      await cl.query('rollback')
      return 0
    } finally {
      cl.release()
    }
  }
  let bad = 0
  for (const x of ids.filter(Boolean)) {
    const [a, b] = await Promise.all([act(x, 'm10@example.com', 'accepted'), act(x, 'c10@example.com', 'cancelled')])
    // Accept first then cancel is refused; cancel first then accept is refused.
    if (a + b !== 1) bad++
  }
  check('same second: exactly one of accept and cancel wins', bad === 0, `${bad} bad`)
})

scenario('two sign-ins, one phone', async () => {
  await makeShop('m11@example.com', 'First Duka')
  const p = new Phone('shared phone', { ...(await account('m11@example.com')), 'jirani-role': 'shop' })
  await p.see('First Duka')
  await p.tap('Back')
  await p.tap('Tap to sign out')
  await p.see('Sign in or create')
  await account('m12@example.com')
  await p.tap('I run a shop')
  await p.tap('I already have one')
  await p.type('Email', 'm12@example.com')
  await p.type('Password', 'not-a-real-one')
  p.w.document.querySelector('.sheet form').dispatchEvent(new p.w.Event('submit', { bubbles: true, cancelable: true }))
  await p.see('Open your shop')
  check('the next person on the phone never sees the first shop', !p.text().includes('First Duka'))
})

// ---------- The phone's own back button ----------
scenario('back button', async () => {
  await makeShop('m13@example.com', 'Back Duka')
  const c = new Phone('customer', { ...(await account('c13@example.com')), ...saved })
  const back = async () => {
    c.w.history.back()
    await sleep(350)
  }
  await c.tap('Order to my door')
  await toCheckout(c, 'Back Duka')
  await c.tap('Change')
  await c.see('Save address')
  await back()
  check('back closes the open sheet and stays at checkout', !c.text().includes('Save address') && c.text().includes('Cash only for now'), c.text().slice(0, 200))
  await back()
  await c.see('Go to checkout')
  await back()
  await c.see('Delivery time')
  await back()
  await c.see('All shops near you')
  check('back steps through the screens one by one', true)
  await back()
  check('back from the shop list goes to the welcome screen', c.text().includes('Your neighbourhood shops'), c.text().slice(0, 200))
  // Closing things on screen must not leave dead presses behind.
  await c.tap('Order to my door')
  await openShop(c, 'Back Duka')
  await c.see('Delivery time')
  await c.tap('Back')
  await sleep(350)
  await back()
  check('no dead press after closing a screen by hand', c.text().includes('Your neighbourhood shops'), c.text().slice(0, 200))
  const m = new Phone('merchant', await account('m13@example.com'))
  await m.tap('I run a shop')
  await m.tap('Items')
  await m.tap('Add')
  await m.see('Add an item')
  m.w.history.back()
  await sleep(350)
  check('shop side: back closes the sheet, not the shop', !m.text().includes('Add an item') && m.text().includes('Back Duka'))
})

scenario('missing order or shop', async () => {
  const c = new Phone('customer', { ...(await account('c14@example.com')), ...saved, 'jirani-role': 'customer' })
  const shop = await makeShop('m14@example.com', 'Gone Duka')
  await c.refresh()
  await c.tap('Gone Duka')
  await q('delete from shops where id = $1', [shop])
  await c.refresh()
  await c.see('not here any more')
  check('a shop that is gone leaves a way back', !!c.find('Back'))
})

await Promise.all(
  [1, 2, 3, 4, 5].map(async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) await j.job().catch((e) => check(j.name, false, e.message))
  }),
)
check('no errors on any phone', errors.length === 0, errors.join('\n'))
console.log(`\n${passed} passed, ${failed.length} failed`)
for (const f of failed) console.log(' -', f)
await server.close()
psql('postgres', '-c', `drop database if exists ${DB} with (force)`)
process.exit(failed.length ? 1 : 0)
