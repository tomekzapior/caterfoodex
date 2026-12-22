import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { containsProfanity, QUESTION_PROFANITY_MESSAGE } from '../../../src/lib/profanity.ts'
import { type AssistantData, buildContext } from './context.ts'
import { assistantErrors, type AssistantErrorCode, type AssistantFailure } from './contract.ts'
import { generateAnswer } from './gemini.ts'
import { clientNetwork, hashNetwork, readQuestion, verifiedSessionId } from './validation.ts'

const origins = new Set([
  'https://caterfoodex.netlify.app',
  'http://127.0.0.1:5220', 'http://localhost:5220',
  'http://127.0.0.1:5173', 'http://localhost:5173',
])
const auth = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }

async function loadData(user: SupabaseClient): Promise<AssistantData> {
  // Limity demo: 500 zamówień po maks. 100 pozycji, 200 klientów, 150 dań.
  // W razie obcięcia listy przez PostgREST nie wysyłaj zaniżonych sum.
  const [orders, clients, dishes] = await Promise.all([
    user.from('orders')
      .select(`order_number,client_id,client_name,event_date,event_time,guest_count,delivery_price,status,
        items:order_items(dish_id,dish_name,quantity,food_cost_unit,selling_price_unit)`, { count: 'exact' })
      .order('event_date', { ascending: false }).order('order_number', { ascending: false })
      .overrideTypes<AssistantData['orders'], { merge: false }>(),
    user.from('clients').select('name', { count: 'exact' })
      .overrideTypes<AssistantData['clients'], { merge: false }>(),
    user.from('dishes').select('id,name,category_id,is_active,category:categories(name)', { count: 'exact' })
      .overrideTypes<AssistantData['dishes'], { merge: false }>(),
  ])
  for (const result of [orders, clients, dishes]) {
    if (result.error || result.count !== result.data.length) throw new Error('Niepełne dane')
  }
  return { orders: orders.data ?? [], clients: clients.data ?? [], dishes: dishes.data ?? [] }
}

type Reservation = {
  remaining_session: number
} & (
  | { allowed: true; reason: null; usage_id: string }
  | { allowed: false; reason: 'session' | 'ip' | 'global'; usage_id: null }
)

const limits = { session: 'LIMIT_SESSION', ip: 'LIMIT_IP', global: 'LIMIT_GLOBAL' } as const

function isReservation(data: unknown): data is Reservation {
  if (!data || typeof data !== 'object' || !('remaining_session' in data) ||
    !('allowed' in data) || !('usage_id' in data) || !('reason' in data)) return false
  if (typeof data.remaining_session !== 'number' || ![0, 1, 2, 3, 4, 5].includes(data.remaining_session)) {
    return false
  }
  if (data.allowed === true) {
    return data.reason === null && typeof data.usage_id === 'string' && data.usage_id.length > 0
  }
  return data.allowed === false && data.usage_id === null &&
    typeof data.reason === 'string' && Object.hasOwn(limits, data.reason)
}

async function refund(server: SupabaseClient, usageId: string) {
  // Usunięcie konkretnego wpisu jest idempotentne, można je bezpiecznie powtórzyć.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await server.rpc('assistant_refund', { p_usage_id: usageId })
      if (!error) return
    } catch {
      // Nie loguj danych żądania ani treści błędu dostawcy.
    }
  }
  console.error('Nie udało się cofnąć użycia asystenta.')
}

export async function handleAssistant(req: Request, env: (name: string) => string | undefined) {
  const origin = req.headers.get('origin')
  const headers = new Headers({ Vary: 'Origin', 'Cache-Control': 'no-store' })
  const fail = (code: AssistantErrorCode, remaining?: number, message?: string) => {
    const [status, fallback] = assistantErrors[code]
    const body: AssistantFailure = { code, message: message ?? fallback, remaining }
    return Response.json(body, { status, headers })
  }

  if (origin !== null) {
    if (!origins.has(origin)) return fail('BAD_REQUEST', undefined, 'Niedozwolony adres strony.')
    headers.set('Access-Control-Allow-Origin', origin)
  }
  if (req.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'authorization, apikey, x-client-info, content-type')
    return new Response(null, { status: 204, headers })
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    return fail('BAD_REQUEST', undefined, 'Użyj metody POST.')
  }

  const token = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token) return fail('UNAUTHORIZED')
  try {
    const url = env('SUPABASE_URL')
    const anon = env('SUPABASE_ANON_KEY')
    const service = env('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !anon || !service) return fail('NOT_CONFIGURED')
    const user = createClient(url, anon, {
      auth, global: { headers: { Authorization: 'Bearer ' + token } },
    })
    const { data: identity, error: authError } = await user.auth.getUser(token)
    if (authError || !identity.user) return fail('UNAUTHORIZED')
    const session = verifiedSessionId(token)
    if (!session) return fail('UNAUTHORIZED')

    // GET: stan licznika sesji bez naliczania pytania i bez wywołania modelu.
    if (req.method === 'GET') {
      const { data: left, error: statusError } = await createClient(url, service, { auth })
        .rpc('assistant_remaining', { p_session: session })
      if (statusError || typeof left !== 'number') return fail('UPSTREAM')
      return Response.json({ remaining: left }, { headers })
    }

    const question = await readQuestion(req)
    if (!question) return fail('BAD_REQUEST')
    if (containsProfanity(question)) return fail('BAD_REQUEST', undefined, QUESTION_PROFANITY_MESSAGE)
    const apiKey = env('GEMINI_API_KEY')?.trim()
    const model = env('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash-lite'
    const dailyLimit = Number(env('ASSISTANT_DAILY_LIMIT')?.trim() || '250')
    const salt = env('ASSISTANT_IP_SALT')?.trim()
    if (!salt || !apiKey || !Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 2147483647) {
      return fail('NOT_CONFIGURED')
    }
    const network = clientNetwork(req.headers)
    if (!network) return fail('BAD_REQUEST', undefined, 'Nie udało się sprawdzić adresu IP.')

    const server = createClient(url, service, { auth })
    const { data, error } = await server.rpc('assistant_consume', {
      p_user: identity.user.id, p_session: session,
      p_ip_hash: await hashNetwork(network, salt), p_daily_limit: dailyLimit,
    })
    if (error || !isReservation(data)) return fail('UPSTREAM')
    if (!data.allowed) return fail(limits[data.reason], data.remaining_session)

    try {
      const context = buildContext(await loadData(user))
      const result = await generateAnswer(question, context, apiKey, model)
      if ('answer' in result) {
        return Response.json({ answer: result.answer, remaining: data.remaining_session }, { headers })
      }
      await refund(server, data.usage_id)
      return fail(result.code)
    } catch {
      await refund(server, data.usage_id)
      return fail('UPSTREAM')
    }
  } catch {
    return fail('UPSTREAM')
  }
}
