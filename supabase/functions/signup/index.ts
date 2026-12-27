// Creates an account with email and password, already confirmed, so no confirmation email
// is needed. The app then signs in normally. Abuse is limited by public.signup_allowed
// (5 an hour per network address, 300 a day). The service-role key lives only here, on the
// server; it is never in the app.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' })

  let email = ''
  let password = ''
  try {
    const body = await req.json()
    email = String(body.email ?? '').trim().toLowerCase()
    password = String(body.password ?? '')
  } catch {
    return reply(400, { error: 'Send an email and a password' })
  }
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return reply(400, { error: 'That email address does not look right' })
  if (password.length < 6 || password.length > 72) return reply(400, { error: 'Use a password of 6 to 72 characters' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  const gate = await admin.rpc('signup_allowed', { p_ip: ip })
  if (gate.error) return reply(500, { error: 'Could not create the account. Try again' })
  if (!gate.data) return reply(429, { error: 'Too many new accounts from here. Try again in an hour' })

  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return reply(409, { error: 'That email already has an account. Sign in instead' })
    return reply(400, { error: 'Could not create the account. Check the email and try again' })
  }
  return reply(200, { ok: true })
})
