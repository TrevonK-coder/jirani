// A tiny stand-in for Supabase, on top of a local Postgres with our real migrations:
// sign-up, sign-in, the few table reads/writes the app makes, and the database functions.
// The access rules are the real ones (every request runs as anon or authenticated).
import http from 'node:http'
import pg from 'pg'

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const id = (s) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error('bad name ' + s)
  return `"${s}"`
}
// Embedded tables the app asks for, as PostgREST would answer them.
const EMBED = {
  'items:shops!inner(demo)': { col: `(select json_build_object('demo', s.demo) from shops s where s.id = t.shop_id) as shops`, where: 'exists (select 1 from shops s where s.id = t.shop_id)' },
  'orders:shops!inner(demo)': { col: `(select json_build_object('demo', s.demo) from shops s where s.id = t.shop_id) as shops`, where: 'exists (select 1 from shops s where s.id = t.shop_id)' },
  'orders:order_lines(item_id,name,unit,emoji,price_minor,qty)': { col: `(select coalesce(json_agg(json_build_object('item_id', l.item_id, 'name', l.name, 'unit', l.unit, 'emoji', l.emoji, 'price_minor', l.price_minor, 'qty', l.qty) order by l.id), '[]') from order_lines l where l.order_id = t.id) as order_lines` },
  'orders:order_events(to_status,at)': { col: `(select coalesce(json_agg(json_build_object('to_status', e.to_status, 'at', e.at) order by e.id), '[]') from order_events e where e.order_id = t.id) as order_events` },
  'ledger_transactions:ledger_entries(account,debit_minor,credit_minor)': { col: `(select coalesce(json_agg(json_build_object('account', e.account, 'debit_minor', e.debit_minor, 'credit_minor', e.credit_minor) order by e.id), '[]') from ledger_entries e where e.transaction_id = t.id) as ledger_entries` },
}
const splitTop = (s) => {
  const out = []
  let depth = 0
  let cur = ''
  for (const c of s.replace(/\s/g, '')) {
    if (c === '(') depth++
    if (c === ')') depth--
    if (c === ',' && !depth) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  return [...out, cur]
}

export async function startServer(db, port) {
  const pool = new pg.Pool({ database: db })
  const log = []
  const server = http.createServer(async (req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
    const send = (code, body) => {
      res.writeHead(code, { ...cors, 'Content-Type': 'application/json' })
      res.end(body === undefined ? '' : JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') return send(200, {})
    let raw = ''
    for await (const c of req) raw += c
    const url = new URL(req.url, 'http://x')
    const body = raw ? JSON.parse(raw) : null
    try {
      if (url.pathname === '/functions/v1/signup') {
        await pool.query('insert into auth.users (email) values ($1)', [body.email])
        return send(200, { ok: true })
      }
      if (url.pathname === '/auth/v1/token') {
        const { rows } = await pool.query('select id, email from auth.users where email = $1', [body.email])
        if (!rows[0]) return send(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' })
        const exp = Math.floor(Date.now() / 1000) + 3600
        const user = { ...rows[0], aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
        return send(200, { access_token: `${b64({ alg: 'none' })}.${b64({ sub: user.id, exp, role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user })
      }
      if (url.pathname.startsWith('/auth/v1/')) return send(204)
      const claims = (() => {
        try {
          return JSON.parse(Buffer.from((req.headers.authorization ?? '').split('.')[1], 'base64url'))
        } catch {
          return null
        }
      })()
      const c = await pool.connect()
      try {
        await c.query('begin')
        await c.query(`set local role ${claims?.sub ? 'authenticated' : 'anon'}`)
        await c.query(`select set_config('request.jwt.claims', $1, true)`, [claims?.sub ? JSON.stringify(claims) : ''])
        const path = url.pathname.replace('/rest/v1/', '')
        let out
        if (path.startsWith('rpc/')) {
          const fn = path.slice(4)
          const keys = Object.keys(body)
          const vals = keys.map((k) => (body[k] !== null && typeof body[k] === 'object' ? JSON.stringify(body[k]) : body[k]))
          const r = await c.query(`select public.${id(fn)}(${keys.map((k, i) => `${id(k)} => $${i + 1}`).join(', ')}) as v`, vals)
          out = r.rows[0].v
        } else {
          const vals = []
          const where = []
          const cols = []
          for (const part of splitTop(url.searchParams.get('select') ?? '*')) {
            if (part.includes('(')) {
              const e = EMBED[`${path}:${part}`]
              if (!e) throw new Error(`stand-in server does not know ${path}:${part}`)
              cols.push(e.col)
              if (e.where) where.push(e.where)
            } else cols.push(part === '*' ? '*' : `t.${id(part)}`)
          }
          for (const [k, v] of url.searchParams) {
            if (['select', 'order', 'limit', 'columns'].includes(k)) continue
            if (k === 'shops.demo') {
              where.push('exists (select 1 from shops s where s.id = t.shop_id and not s.demo)')
              continue
            }
            const [op, ...rest] = v.split('.')
            const val = rest.join('.')
            if (op === 'eq') where.push(`t.${id(k)}::text = $${vals.push(val)}`)
            else if (op === 'in') where.push(`t.${id(k)}::text = any($${vals.push(val.slice(1, -1).split(','))})`)
            else throw new Error('filter ' + v)
          }
          const w = where.length ? ' where ' + where.join(' and ') : ''
          if (req.method === 'GET') {
            const o = url.searchParams.get('order')
            const by = o ? ` order by t.${id(o.split('.')[0])} ${o.includes('.desc') ? 'desc' : 'asc'}` : ''
            out = (await c.query(`select ${cols.join(', ')} from ${id(path)} t${w}${by} limit ${Number(url.searchParams.get('limit') ?? 1000)}`, vals)).rows
          } else if (req.method === 'PATCH') {
            const set = Object.keys(body).map((k) => `${id(k)} = $${vals.push(body[k])}`)
            out = (await c.query(`update ${id(path)} t set ${set.join(', ')}${w} returning ${cols.join(', ')}`, vals)).rows
          } else if (req.method === 'DELETE') {
            if (!w) throw new Error('delete without a filter')
            out = (await c.query(`delete from ${id(path)} t${w} returning ${cols.join(', ')}`, vals)).rows
          } else if (req.method === 'POST') {
            const ks = Object.keys(body)
            out = (await c.query(`insert into ${id(path)} as t (${ks.map(id).join(', ')}) values (${ks.map((k) => `$${vals.push(body[k])}`).join(', ')}) returning ${cols.join(', ')}`, vals)).rows
          }
          // bigint columns arrive as text from pg; PostgREST sends numbers.
          const num = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /_minor$/.test(k) ? Number(v) : v])))
          out = num(out)
          if ((req.headers.accept ?? '').includes('vnd.pgrst.object')) out = out[0]
        }
        await c.query('commit')
        send(200, out ?? null)
      } catch (e) {
        await c.query('rollback')
        log.push(`${req.method} ${url.pathname}: ${e.message}`)
        send(e.code === '42501' ? 403 : 400, { code: e.code, message: e.message })
      } finally {
        c.release()
      }
    } catch (e) {
      log.push(`${req.method} ${url.pathname}: ${e.message}`)
      send(500, { message: e.message })
    }
  })
  await new Promise((r) => server.listen(port, '127.0.0.1', r))
  return { pool, log, close: () => (server.close(), pool.end()) }
}
