// Paying the shop's own M-Pesa till: a shop owner, a customer, a rider and a staff member on their own
// phones, against the real database rules. Same set-up as run.mjs (see README.md).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { errors, Phone, sleep } from './phone.mjs'
import { startServer } from './server.mjs'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const DB = `jirani_till_${process.pid}`
const PORT = 5599
const psql = (db, ...a) => execFileSync('psql', ['-qX', '-v', 'ON_ERROR_STOP=1', '-d', db, ...a], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()
let passed = 0
const check = (name, ok, info = '') => {
  if (!ok) throw new Error(`FAIL ${name} ${String(info).slice(0, 700)}`)
  passed++
  console.log('pass', name)
}

psql('postgres', '-c', `create database ${DB}`)
let server
try {
  psql(DB, '-f', here('../../supabase/tests/stub.sql'))
  const files = fs.readdirSync(here('../../supabase/migrations')).sort()
  const last = files.findIndex((f) => f.includes('till_payments'))
  for (const f of files.slice(0, last)) psql(DB, '-f', here('../../supabase/migrations/' + f))
  server = await startServer(DB, PORT)
  const q = async (sql, v) => (await server.pool.query(sql, v)).rows
  const one = async (sql, v) => Object.values((await q(sql, v))[0] ?? {})[0]
  const account = async (email, extra = {}) => {
    await q('insert into auth.users (email) values ($1) on conflict do nothing', [email])
    const s = await (await fetch(`http://127.0.0.1:${PORT}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email }) })).json()
    return { 'sb-127-auth-token': s, ...extra }
  }
  const uid = (email) => one('select id from auth.users where email = $1', [email])
  const saved = { 'jirani-real-v1': { basket: { shopId: null, qty: {} }, profile: { name: 'Test Customer', phone: '0733000111', estate: 'Pioneer', landmark: 'Blue gate next to the church' } } }
  const last1 = () => q('select id, code, status, payment, payment_status, till, mpesa_code, refund from orders order by created_at desc limit 1').then((r) => r[0])
  const settle = () => sleep(350)

  // ---------- A shop and a cash order from before the change, then the change goes in ----------
  const owner = await account('owner@example.com', { 'jirani-role': 'shop' })
  const cust = await account('cust@example.com', { ...saved, 'jirani-role': 'customer' })
  const shop = await one(
    `insert into shops (slug, owner_id, owner_name, name, category, plan, estate, phone, is_open, lat, lng, hours) values ('s-1', $1, 'Test Owner', 'Till Duka', 'general', 'commission', 'Pioneer', '0712345678', true, 0.507, 35.27, '7am') returning id`,
    [await uid('owner@example.com')],
  )
  await q(`insert into items (shop_id, name, unit, price_minor) values ($1, 'Milk', 'piece', 18500)`, [shop])
  await q(
    `insert into orders (code, idempotency_key, shop_id, customer_id, shop_plan, customer_name, customer_phone, estate, landmark, lat, lng, subtotal_minor, delivery_fee_minor, payment, payment_status)
     values ('JR-OLD', 'old-key-01', $1, $2, 'commission', 'Old Customer', '0712345678', 'Pioneer', 'gate', 0.5, 35.27, 18500, 5000, 'cash', 'cash_due')`,
    [shop, await uid('cust@example.com')],
  )
  for (const f of files.slice(last)) psql(DB, '-1', '-f', here('../../supabase/migrations/' + f)) // one transaction, as on Supabase
  check('the database change goes in with a shop and an open order there', (await one(`select payment_status from orders where code = 'JR-OLD'`)) === 'cash_due')

  // ---------- The owner of an existing shop adds the till ----------
  const m = new Phone('owner', owner)
  await m.see('Old Customer')
  await m.tap('Accept order')
  await m.see('Accepted. Start packing')
  check('an old cash order still works', (await one(`select status from orders where code = 'JR-OLD'`)) === 'accepted')
  await m.tap('Add your M-Pesa till number')
  await m.tap('Save my till')
  await m.see('A till number has 5 to 7 digits')
  await m.type('Till number', '0712345678')
  await m.see('That is a phone number')
  await m.type('Till number', '123456')
  await m.type('Type it again', '123465')
  await m.tap('Save my till')
  await m.see('The two numbers are not the same')
  check('wrong tills are stopped before they are saved', (await one('select mpesa_till from shops where id = $1', [shop])) === null)
  await m.type('Type it again', '123 456')
  await m.tap('Save my till')
  await m.see('Customers now pay till 123456')
  await settle()
  check('existing shop: the till is saved, and the card is gone', (await one('select mpesa_till from shops where id = $1', [shop])) === '123456' && !m.find('Add your M-Pesa till number') && m.text().includes('Till 123456'))

  // ---------- Staff ----------
  await q(`insert into auth.users (email) values ('staff@example.com')`)
  await q(`insert into user_roles values ($1, 'shop_staff', 'shop', $2)`, [await uid('staff@example.com'), shop])
  const s = new Phone('staff', await account('staff@example.com', { 'jirani-role': 'shop' }))
  await s.tap('Shop details')
  await s.tap('M-Pesa till 123456')
  await s.see("Only the shop's owner can change this")
  check('staff see the till but cannot change it', !s.find('Save my till'))

  // ---------- A customer pays ----------
  const c = new Phone('customer', cust)
  const buy = async () => {
    await c.tap('Home').catch(() => {})
    for (let i = 0; i < 200 && !c.w.document.querySelector('.shop-card'); i++) await sleep(25)
    c.w.document.querySelector('.shop-card').click()
    await c.tap('Add Milk')
    await c.tap('View basket')
    await c.tap('Go to checkout')
  }
  await buy()
  await c.see("M-Pesa to the shop's till 123456")
  check('checkout: M-Pesa to the till, no cash', !/Cash on delivery|Cash only/.test(c.text()) && c.text().includes('pay KSh 255'))
  await c.tap('Place order')
  await c.see('Pay the shop to start')
  let o = await last1()
  check('the order waits for the money', o.status === 'placed' && o.payment === 'mpesa' && o.payment_status === 'pending' && o.till === '123456')
  check('the customer sees the till, the shop and the full amount', /Pay Till Duka with M-Pesa/.test(c.text()) && !!c.find('Copy till number 123456') && !!c.find('Copy amount 255') && c.text().includes('covers delivery and the tip'))
  await m.refresh()
  await m.tap('New')
  await m.see('Not paid yet: KSh 255')
  check('the shop sees it is not paid, and has no Accept', !m.find('Accept order') && !m.find('is there. Accept') && m.text().includes("Don't pack it yet"))
  await c.tap('I have paid')
  await c.see('The code has 10 letters and numbers')
  await c.type('M-Pesa code', 'TST0000001 Confirmed. Ksh255.00 paid to TILL DUKA. on 31/12/26 at 4:20 PM. New M-PESA balance is Ksh1,000.00.')
  await c.tap('I have paid')
  await c.see('Test Owner is checking your payment')
  o = await last1()
  check('the whole message can be pasted; only the code is kept', o.mpesa_code === 'TST0000001' && o.payment_status === 'pending' && o.status === 'placed')
  check('a code is shown as waiting, never as paid', !/Paid KSh|Packing your order/.test(c.text()))

  // ---------- The shop does not find it, then does ----------
  await m.refresh()
  await m.see('Look in your M-Pesa for KSh 255')
  await m.tap('Not there, or wrong amount')
  await m.see('You could not find KSh 255')
  await c.refresh()
  await c.see("Test Owner can't find KSh 255")
  check('the customer is told what to compare, and not to pay twice', c.text().includes("Don't pay twice") && !!c.find('Call Test Owner'))
  await c.type('M-Pesa code', 'tst0000002')
  await c.tap('Ask the shop to look again')
  await c.see('Test Owner is checking your payment')
  await m.refresh()
  await m.see('TST0000002')
  m.offline = true
  await m.tap('is there. Accept')
  await m.see('No connection')
  await sleep(200)
  check('no internet: the shop screen does not say accepted', !m.text().includes('Paid and accepted'))
  m.offline = false
  await m.refresh()
  await m.tap('is there. Accept')
  await m.see('Paid and accepted. Start packing!')
  o = await last1()
  check('money there: paid and accepted with one tap', o.status === 'accepted' && o.payment_status === 'paid')
  await c.refresh()
  await c.see('Paid KSh 255')
  check('the customer sees paid, and that the shop is packing', c.text().includes('Packing your order') && c.text().includes('Nothing to pay the rider'))

  // ---------- The rider ----------
  await m.tap('Riders')
  await m.tap('Add a rider')
  await m.type("Rider's name", 'Test Rider')
  await m.type('Phone number', '0722000999')
  await m.tap('Add rider')
  await m.see('Code for Test Rider')
  const code = m.w.document.querySelector('.join-code').textContent.trim()
  await m.tap('Close')
  const r = new Phone('rider', await account('rider@example.com', { 'jirani-role': 'rider' }))
  await r.type('Code', code)
  await r.tap('Join this shop')
  await r.see("You're online")
  await m.tap('Orders')
  await m.tap('Active')
  await m.see('Test Customer')
  const card = [...m.w.document.querySelectorAll('.m-order')].find((x) => x.textContent.includes('Test Customer'))
  ;[...card.querySelectorAll('.rider-chip')].find((x) => x.textContent.includes('Test Rider')).click()
  await m.see('You pay Test Rider KSh 70')
  check('the shop sees what it owes the rider: delivery 50 + tip 20', m.text().includes('Delivery KSh 50 + tip KSh 20'))
  await r.refresh()
  await r.see('Already paid. Collect nothing')
  check('the rider collects nothing, and the shop pays them', r.text().includes('Test Owner pays you KSh 70') && !/Collect KSh/.test(r.text()))
  await r.tap("I've picked it up")
  await settle()
  await r.tap('Mark as delivered')
  await r.see('Delivered! Test Owner pays you KSh 70')
  await m.refresh()
  await m.tap('Riders')
  await m.see('You pay Test Rider KSh 70 for today')
  check('the day total for the rider shows in Riders', true)
  check('7% on the goods only (KSh 13)', Number(await one(`select e.debit_minor from ledger_entries e join ledger_transactions t on t.id = e.transaction_id where t.order_id = $1 and e.debit_minor > 0`, [o.id])) === 1300)
  await m.tap('Orders')

  // ---------- The same code again, then a cancel ----------
  await c.reopen()
  await buy()
  await c.tap('Place order')
  await c.see('Pay the shop to start')
  await c.type('M-Pesa code', 'TST0000002')
  await c.tap('I have paid')
  await c.see('That code is already on another order')
  check('a used code is refused on a second order', (await last1()).mpesa_code === null)
  await c.type('M-Pesa code', 'TST0000003')
  await c.tap('I have paid')
  await c.see('is checking your payment')
  await c.tap('Cancel order')
  await c.see('has to send that money back to you. Jirani does not hold it')
  await c.tap('Yes, cancel')
  await c.see('Test Owner has to send KSh 255 back')
  await m.refresh()
  await m.see('Cancelled: did KSh 255 arrive?')
  await m.tap('I sent it back')
  await settle()
  check('refund marked by the shop', (await last1()).refund === 'sent' && !m.text().includes('did KSh 255 arrive?'))
  await c.refresh()
  await c.see('Test Owner says KSh 255 was sent back')
  check('the customer sees who says so, and where to look', c.text().includes('Check your M-Pesa messages'))

  // ---------- The shop declines before a code; the customer had paid ----------
  await c.reopen()
  await buy()
  await c.tap('Place order')
  await c.see('Pay the shop to start')
  await m.refresh()
  await m.tap('New')
  await m.see('Not paid yet')
  await m.tap('Decline')
  await m.tap('Yes, decline')
  await settle()
  await c.refresh()
  await c.tap('Did you already pay? Tell the shop')
  await c.type('M-Pesa code', 'TST0000004')
  await c.tap('Tell the shop')
  await c.see('has to send KSh 255 back')
  await m.refresh()
  await m.see('did KSh 255 arrive?')
  await m.tap('No money came')
  await settle()
  await c.refresh()
  await c.see('says no money came')
  check('paid while the shop declined: the shop is told and answers', (await last1()).payment_status === 'failed')

  // ---------- The till changes while someone is at checkout ----------
  await c.reopen()
  await buy()
  await c.see('till 123456')
  await m.tap('Shop details')
  await m.tap('M-Pesa till 123456')
  await m.type('Till number', '654321')
  await m.type('Type it again', '654321')
  await m.tap('Save my till')
  await m.see('Customers now pay till 654321')
  await c.tap('Place order')
  await c.see('Pay the shop to start')
  check('the customer is given the new till, not the one they saw before', !!c.find('Copy till number 654321') && (await last1()).till === '654321')
  await m.tap('Shop details')
  await m.tap('M-Pesa till 654321')
  await m.tap('Remove the till and take cash')
  await m.tap('Yes, take cash')
  await m.see('You now take cash')
  await c.reopen()
  await c.tap('Orders')
  await c.tap('Pay the shop to start').catch(() => c.w.document.querySelector('.order-row').click())
  await c.see('Till number')
  check('an order already placed keeps its till', !!c.find('Copy till number 654321'))
  c.reopen()
  await buy()
  await c.see('Cash only for now at this shop')
  await m.tap('Shop details')
  await m.tap('No M-Pesa till yet')
  await m.type('Till number', '55555')
  await m.type('Type it again', '55555')
  await m.tap('Save my till')
  await m.see('Customers now pay till 55555')
  const before = await one('select count(*)::int from orders')
  await c.tap('Place order')
  await c.see('This shop now takes M-Pesa on its till')
  await c.see("M-Pesa to the shop's till 55555")
  check('till added during checkout: no wrong order, and the screen shows the till', (await one('select count(*)::int from orders')) === before)
  await c.tap('Place order')
  await c.see('Pay the shop to start')
  check('the next tap places it on the till', (await last1()).till === '55555')

  check('no errors on any phone', errors.length === 0, errors.join('\n'))
  console.log(`\nALL ${passed} TILL CHECKS PASSED`)
} catch (e) {
  console.error(e.message)
  if (errors.length) console.error('page errors:', errors.slice(0, 5))
  if (server) console.error('server log:', server.log.slice(-6))
  process.exitCode = 1
} finally {
  await server?.close()
  psql('postgres', '-c', `drop database if exists ${DB} with (force)`)
}
process.exit()
