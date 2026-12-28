import { parseLead, type Lead } from './lead.ts'

/** Усе зовнішнє приходить ззовні, щоб функцію можна було перевірити тестами. */
export type Deps = {
  /** Чи підтвердив Cloudflare Turnstile, що це людина. */
  verifyHuman: (token: string, ip: string | null) => Promise<boolean>
  /** Записує заявку. 'limited' — забагато заявок з однієї адреси. */
  saveLead: (lead: Lead, ip: string | null) => Promise<'created' | 'limited'>
  /** Лише назва збою. Дані заявки сюди не передавати. */
  logFailure: (what: string) => void
}

/** Найдовша правильна заявка в UTF-8 разом із токеном Turnstile менша. */
const maxBodyLength = 20_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info, x-region, x-supabase-api-version, traceparent, tracestate, baggage',
  'Access-Control-Max-Age': '86400',
}

function reply(status: number, body: object) {
  return Response.json(body, { status, headers: cors })
}

/**
 * cf-connecting-ip записує Cloudflare перед Supabase, а перше значення
 * x-forwarded-for може підставити сам відвідувач. Тому воно лише запасне.
 */
function clientIp(headers: Headers) {
  return (
    headers.get('cf-connecting-ip') ??
    headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    null
  )
}

export async function handleCreateLead(request: Request, deps: Deps) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return reply(405, { error: 'method' })

  let input: unknown
  try {
    const body = await request.text()
    if (body.length > maxBodyLength) return reply(413, { error: 'invalid' })
    input = JSON.parse(body)
  } catch {
    return reply(400, { error: 'invalid' })
  }

  const { lead, errors } = parseLead(input)
  if (!lead) return reply(400, { error: 'invalid', fields: errors })

  const token = (input as { turnstileToken?: unknown }).turnstileToken
  if (typeof token !== 'string' || !token || token.length > 2048) {
    return reply(403, { error: 'human' })
  }

  const ip = clientIp(request.headers)
  try {
    if (!(await deps.verifyHuman(token, ip))) {
      return reply(403, { error: 'human' })
    }
  } catch {
    deps.logFailure('turnstile')
    return reply(503, { error: 'unavailable' })
  }

  try {
    if ((await deps.saveLead(lead, ip)) === 'limited') {
      return reply(429, { error: 'limited' })
    }
  } catch {
    deps.logFailure('database')
    return reply(503, { error: 'unavailable' })
  }
  return reply(200, { ok: true })
}
