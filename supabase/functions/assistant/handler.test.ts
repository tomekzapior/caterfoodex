import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleAssistant } from './handler.ts'
import { hashNetwork } from './validation.ts'

const userId = crypto.randomUUID()
const session = crypto.randomUUID()
const reservation = { allowed: true, reason: null, usage_id: crypto.randomUUID(), remaining_session: 1 }
const secrets: Record<string, string> = {
  SUPABASE_URL: 'https://test.invalid',
  SUPABASE_ANON_KEY: crypto.randomUUID(), SUPABASE_SERVICE_ROLE_KEY: crypto.randomUUID(),
  GEMINI_API_KEY: crypto.randomUUID(), ASSISTANT_IP_SALT: crypto.randomUUID(),
}
const origin = 'https://caterfoodex.netlify.app'
const ip = '192.0.2.1'
function request(options: { session?: string; body?: string; headers?: Record<string, string> } = {}) {
  const payload = JSON.stringify({ session_id: options.session ?? session })
  return new Request('https://test.invalid/functions/v1/assistant', {
    method: 'POST',
    headers: {
      origin, 'cf-connecting-ip': ip, 'content-type': 'application/json',
      authorization: 'Bearer a.' + btoa(payload).replace(/=/g, '') + '.b',
      ...options.headers,
    },
    body: options.body ?? JSON.stringify({ question: ' Ile zamówień? ' }),
  })
}

// Prawdziwy supabase-js, wszystkie połączenia przechwytuje atrapa fetch.
function simulate(options: {
  authStatus?: number
  reason?: 'ip' | 'session' | 'global'
  dataFailure?: boolean
  gemini?: () => Response
} = {}) {
  const calls: Request[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    calls.push(req)
    const path = new URL(req.url).pathname
    if (path === '/auth/v1/user') return Response.json({ id: userId }, { status: options.authStatus ?? 200 })
    if (path.endsWith('/assistant_consume')) {
      return Response.json(options.reason ? {
        allowed: false, reason: options.reason, usage_id: null, remaining_session: 0,
      } : reservation)
    }
    if (path.endsWith('/assistant_refund')) return new Response(null, { status: 204 })
    if (path.endsWith('/assistant_remaining')) return Response.json(2)
    if (path.startsWith('/rest/v1/')) {
      if (options.dataFailure) return Response.json({}, { status: 403 })
      if (path.endsWith('/clients')) {
        return Response.json([{ name: 'Firma 500-555-555', notes: 'Treść klienta' }], {
          headers: { 'Content-Range': '0-0/1' },
        })
      }
      if (path.endsWith('/orders')) {
        return Response.json([{
          order_number: 'CF-1', event_date: '2026-01-01', status: 'done', items: [],
          client_id: 'a', client_name: 'Firma test@example.org', delivery_price: '0',
          notes: 'Treść zamówienia',
        }], { headers: { 'Content-Range': '0-0/1' } })
      }
      return Response.json([], { headers: { 'Content-Range': '*/0' } })
    }
    if (path.endsWith(':generateContent')) {
      return options.gemini?.() ?? Response.json({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'test' }, { text: ' Brak danych. ' }] } }],
      })
    }
    throw new Error('Nieoczekiwane żądanie')
  })
  return calls
}
const env = (name: string) => secrets[name]
afterEach(() => vi.unstubAllGlobals())

describe('assistant', () => {
  it('obsługuje preflight tylko dla dozwolonych źródeł', async () => {
    const calls = simulate()
    for (const address of [origin, 'http://localhost:5220', 'http://127.0.0.1:5173',
      'http://localhost:5173', 'http://127.0.0.1:5220']) {
      const req = new Request('https://test.invalid', { method: 'OPTIONS', headers: { origin: address } })
      const res = await handleAssistant(req, env)
      expect(res.status).toBe(204)
      expect(res.headers.get('access-control-allow-origin')).toBe(address)
    }
    const blocked = await handleAssistant(request({ headers: { origin: origin + '.invalid' } }), env)
    expect(blocked.headers.has('access-control-allow-origin')).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('wymaga tokenu, potwierdzenia przez Auth i session_id', async () => {
    const calls = simulate({ authStatus: 401 })
    const missing = await handleAssistant(request({ headers: { authorization: '' } }), env)
    expect(missing.status).toBe(401)
    expect(calls).toHaveLength(0)
    expect((await handleAssistant(request(), env)).status).toBe(401)
    expect(calls).toHaveLength(1)
    const valid = simulate()
    const invalid = await handleAssistant(request({ session: '' }), env)
    expect(invalid.status).toBe(401)
    expect(valid).toHaveLength(1)
    expect(valid[0].url.endsWith('/auth/v1/user')).toBe(true)
  })

  it.each(['Ty idioto!', 'Co z k.u.r.w.a?', 'd3b1l'])(
    'odrzuca pytanie przed naliczeniem limitu (%s)', async (question) => {
      const calls = simulate()
      const res = await handleAssistant(request({ body: JSON.stringify({ question }) }), env)
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ code: 'BAD_REQUEST', message: 'Pytanie zawiera niedozwolone słowo.' })
      expect(calls.map((call) => new URL(call.url).pathname)).toEqual(['/auth/v1/user'])
    },
  )

  it('przyjmuje pytanie o shiitake', async () => {
    const calls = simulate()
    const body = JSON.stringify({ question: 'Ile dań zawiera grzyby shiitake?' })
    expect((await handleAssistant(request({ body }), env)).status).toBe(200)
    expect(calls.filter((call) => call.url.endsWith('/assistant_consume'))).toHaveLength(1)
  })

  it('odrzuca złe dane i brak konfiguracji przed rezerwacją', async () => {
    const calls = simulate()
    for (const req of [
      request({ body: 'x' }), request({ body: '{"question":"aa"}' }),
      request({ body: ' '.repeat(9000) + '{"question":"Test"}' }),
      request({ headers: { 'cf-connecting-ip': '', 'x-forwarded-for': ip } }),
    ]) expect((await handleAssistant(req, env)).status).toBe(400)
    const res = await handleAssistant(request(), (name) => name === 'GEMINI_API_KEY' ? undefined : env(name))
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ code: 'NOT_CONFIGURED' })
    expect(calls.every((r) => r.url.endsWith('/auth/v1/user'))).toBe(true)
  })

  it.each([undefined, '', '   '])('wymaga soli przed zajęciem limitu (%s)', async (salt) => {
    const calls = simulate()
    const res = await handleAssistant(request(), (name) => name === 'ASSISTANT_IP_SALT' ? salt : env(name))
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ code: 'NOT_CONFIGURED' })
    expect(calls.every((call) => call.url.endsWith('/auth/v1/user'))).toBe(true)
  })

  it.each(['session', 'ip', 'global'] as const)('kończy po odmowie limitu %s', async (reason) => {
    const calls = simulate({ reason })
    const res = await handleAssistant(request(), env)
    expect(res.status).toBe(429)
    expect(await res.json()).toMatchObject({ code: 'LIMIT_' + reason.toUpperCase(), remaining: 0 })
    expect(calls).toHaveLength(2)
  })

  it('rezerwuje po weryfikacji, czyta jako użytkownik i przekazuje tylko dane dla modelu', async () => {
    const calls = simulate()
    const req = request()
    const res = await handleAssistant(req, env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ answer: 'Brak danych.', remaining: 1 })
    expect(calls).toHaveLength(6)
    expect(calls[0].headers.get('authorization') === req.headers.get('authorization')).toBe(true)
    expect(calls[1].headers.get('apikey') === secrets.SUPABASE_SERVICE_ROLE_KEY).toBe(true)
    expect(await calls[1].json()).toEqual({
      p_user: userId, p_session: session, p_ip_hash: await hashNetwork(ip, secrets.ASSISTANT_IP_SALT),
      p_daily_limit: 250,
    })
    for (const call of calls.slice(2, 5)) {
      expect(call.headers.get('authorization') === req.headers.get('authorization')).toBe(true)
      expect(call.headers.get('apikey') === secrets.SUPABASE_ANON_KEY).toBe(true)
      expect(call.url).not.toMatch(/email|phone|address|notes/)
    }
    const google = calls[5]
    expect(google.url.endsWith('/gemini-3.5-flash-lite:generateContent')).toBe(true)
    expect(google.headers.get('x-goog-api-key') === secrets.GEMINI_API_KEY).toBe(true)
    expect(google.headers.has('authorization')).toBe(false)
    const body = await google.json()
    expect(body.generationConfig).toEqual({ maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'low' } })
    expect(body.contents[0].parts).toHaveLength(2)
    expect(JSON.stringify(body)).not.toMatch(/Treść|notatk|test@example|500-555/i)
    expect(body.contents[0].parts[0].text).toContain('[telefon]')
    expect(body.contents[0].parts[1].text).toContain('"Ile zamówień?"')
    expect(JSON.stringify(body).includes(secrets.GEMINI_API_KEY)).toBe(false)
  })

  it('ponawia raz po chwilowym błędzie Google', async () => {
    let attempt = 0
    const calls = simulate({
      gemini: () => attempt++ === 0 ? new Response(null, { status: 503 }) : Response.json({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Grudzień.' }] } }],
      }),
    })
    const res = await handleAssistant(request(), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ answer: 'Grudzień.' })
    expect(calls.filter((call) => call.url.includes('generateContent'))).toHaveLength(2)
  })

  it.each([
    ['limit Google', () => new Response(null, { status: 429 }), 'UPSTREAM_LIMIT'],
    ['błąd Google', () => new Response(null, { status: 500 }), 'UPSTREAM'],
    ['timeout', () => { throw new DOMException('timeout', 'TimeoutError') }, 'UPSTREAM'],
    ['blokada', () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } }), 'UPSTREAM'],
    ['blokada odpowiedzi', () => Response.json({ candidates: [{ finishReason: 'SAFETY' }] }), 'UPSTREAM'],
    ['pusta odpowiedź', () => Response.json({ candidates: [] }), 'UPSTREAM'],
    ['błąd bazy', undefined, 'UPSTREAM'],
  ] as const)('zwraca pytanie po błędzie (%s)', async (_, gemini, code) => {
    const calls = simulate({ gemini, dataFailure: !gemini })
    const res = await handleAssistant(request(), env)
    expect(res.status).toBe(code === 'UPSTREAM_LIMIT' ? 429 : 502)
    expect(await res.json()).toMatchObject({ code })
    const last = calls[calls.length - 1]
    expect(last.url.endsWith('/assistant_refund')).toBe(true)
    expect(last.headers.get('apikey') === secrets.SUPABASE_SERVICE_ROLE_KEY).toBe(true)
    expect(await last.json()).toEqual({ p_usage_id: reservation.usage_id })
    if (!gemini) expect(calls.some((call) => call.url.includes('generateContent'))).toBe(false)
  })

  it('podaje stan licznika bez naliczania pytania', async () => {
    const calls = simulate()
    const post = request()
    const res = await handleAssistant(new Request(post.url, { method: 'GET', headers: post.headers }), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ remaining: 2 })
    expect(calls.some((call) => call.url.endsWith('/assistant_consume'))).toBe(false)
    expect(calls.some((call) => call.url.includes('generateContent'))).toBe(false)
  })
})
