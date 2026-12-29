import { cleanRecord, type ErrorRecord } from './record.ts'

/** Усе зовнішнє приходить ззовні, щоб функцію можна було перевірити тестами. */
export type Deps = {
  /** Чий це вхід. null — людина не ввійшла або вхід застарів. */
  findUser: (token: string) => Promise<string | null>
  saveError: (
    record: ErrorRecord,
    userId: string | null,
    ip: string | null,
  ) => Promise<void>
  /** Лише назва збою. */
  logFailure: (what: string) => void
}

const maxBodyLength = 4_000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Max-Age': '86400',
}

const reply = (status: number) => new Response(null, { status, headers: cors })

/** cf-connecting-ip записує Cloudflare, x-forwarded-for можна підробити. */
const clientIp = (headers: Headers) =>
  headers.get('cf-connecting-ip') ??
  headers.get('x-forwarded-for')?.split(',')[0].trim() ??
  null

export async function handleLogError(request: Request, deps: Deps) {
  if (request.method === 'OPTIONS') return reply(204)
  if (request.method !== 'POST') return reply(405)

  let record: ErrorRecord | null
  try {
    const body = await request.text()
    if (body.length > maxBodyLength) return reply(413)
    record = cleanRecord(JSON.parse(body))
  } catch {
    return reply(400)
  }
  if (!record) return reply(400)

  // Без ролі запис теж корисний, тому збій входу його не зупиняє.
  let userId: string | null = null
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(
    request.headers.get('authorization') ?? '',
  )?.[1]
  if (token) {
    try {
      userId = await deps.findUser(token)
    } catch {
      deps.logFailure('auth')
    }
  }

  try {
    await deps.saveError(record, userId, clientIp(request.headers))
  } catch {
    deps.logFailure('database')
    return reply(503)
  }
  return reply(204)
}
