import { isUuid, parseAccount, type Account } from './account.ts'

/** Усе, що звертається до мережі. У тестах це заміняють. */
export type Deps = {
  /** Чи належить токен активному адміністратору. null — токен не діє. */
  isAdmin: (token: string) => Promise<boolean | null>
  /** Створює вхід без листа. null — така пошта вже є. */
  createUser: (email: string) => Promise<string | null>
  saveAccount: (
    id: string,
    account: Account,
  ) => Promise<{
    result: 'created' | 'lead' | 'teacher'
    leadStatus: string | null
  }>
  sendInvite: (email: string) => Promise<'sent' | 'limited'>
  /** Прибирає щойно створений акаунт і повертає заявку до попереднього статусу. */
  discardAccount: (id: string, leadStatus: string | null) => Promise<void>
  /** Пошта учня або викладача. null — немає такого або вхід вимкнено. */
  findInvited: (
    id: string,
  ) => Promise<{ email: string; pending: boolean } | null>
  logFailure: (what: string) => void
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info, x-region, x-supabase-api-version, traceparent, tracestate, baggage',
  'Access-Control-Max-Age': '86400',
}

const maxBodyLength = 10_000

function reply(status: number, body: object) {
  return Response.json(body, { status, headers: cors })
}

async function invite(account: Account, deps: Deps) {
  const id = await deps.createUser(account.email)
  if (!id) return reply(409, { error: 'email' })

  // Далі або все вдасться, або щойно створене зникне.
  let leadStatus: string | null = null
  let failure: Response
  try {
    const saved = await deps.saveAccount(id, account)
    leadStatus = saved.leadStatus
    if (saved.result === 'created') {
      // Лист останнім: посилання не має вести до акаунта, якого немає.
      if ((await deps.sendInvite(account.email)) === 'sent') {
        return reply(200, { ok: true })
      }
      failure = reply(429, { error: 'limited' })
    } else {
      failure = reply(409, { error: saved.result })
    }
  } catch {
    deps.logFailure('invite')
    failure = reply(503, { error: 'unavailable' })
  }

  try {
    await deps.discardAccount(id, leadStatus)
  } catch {
    deps.logFailure('cleanup')
    return reply(500, { error: 'cleanup' })
  }
  return failure
}

async function resend(id: string, deps: Deps) {
  const invited = await deps.findInvited(id)
  if (!invited) return reply(404, { error: 'missing' })
  if (!invited.pending) return reply(409, { error: 'activated' })
  if ((await deps.sendInvite(invited.email)) === 'limited') {
    return reply(429, { error: 'limited' })
  }
  return reply(200, { ok: true })
}

export async function handleInviteUser(request: Request, deps: Deps) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return reply(405, { error: 'method' })

  try {
    // Спершу хто питає, і лише потім що: чужому не кажемо навіть про помилки.
    const token = /^Bearer (.+)$/i.exec(
      request.headers.get('authorization') ?? '',
    )?.[1]
    const isAdmin = token ? await deps.isAdmin(token) : null
    if (isAdmin === null) return reply(401, { error: 'signedOut' })
    if (!isAdmin) return reply(403, { error: 'forbidden' })

    const body = await request.text()
    if (body.length > maxBodyLength) return reply(413, { error: 'invalid' })
    let input: Record<string, unknown> | null
    try {
      input = JSON.parse(body)
    } catch {
      return reply(400, { error: 'invalid' })
    }

    if (input?.action === 'resend') {
      if (!isUuid(input.id)) return reply(400, { error: 'invalid' })
      return await resend(input.id, deps)
    }
    if (input?.action !== 'invite') return reply(400, { error: 'invalid' })

    const { account, errors } = parseAccount(input.account)
    if (!account) return reply(400, { error: 'invalid', fields: errors })
    return await invite(account, deps)
  } catch {
    deps.logFailure('request')
    return reply(503, { error: 'unavailable' })
  }
}
