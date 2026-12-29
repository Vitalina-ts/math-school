import {
  cleanRecord,
  cleanText,
  type ErrorInput,
} from '../../supabase/functions/log-error/record'
import {
  answerCode,
  errorPlace,
  isOrdinaryRefusal,
  requestTarget,
} from './errorDetails'

/*
 * Журнал помилок. Усе тут іде у фоні й мовчить про власні збої: якщо журнал не
 * працює, сайт цього не помічає.
 */

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Скільки різних помилок надсилає одна відкрита сторінка. */
const maxReports = 10
const sent = new Set<string>()

let readToken: () => Promise<string | undefined> = async () => undefined
/** Токен потрібен, щоб сервер дізнався роль. Сам токен у журнал не потрапляє. */
export function setTokenReader(reader: typeof readToken) {
  readToken = reader
}

const timeout = (ms: number) =>
  new Promise<undefined>((resolve) => setTimeout(resolve, ms))

type Details<T> = T extends unknown ? Omit<T, 'page' | 'version'> : never

async function report(details: Details<ErrorInput>) {
  if (!url || !key || !navigator.onLine) return
  try {
    const input = {
      ...details,
      page: window.location.pathname,
      version: __APP_VERSION__,
    } as ErrorInput
    const record = cleanRecord(input)
    if (!record) return
    // Однакову помилку сторінка надсилає раз, навіть якщо вона повторюється.
    const id = JSON.stringify(record)
    if (sent.has(id) || sent.size >= maxReports) return
    sent.add(id)

    const token = await Promise.race([
      readToken().catch(() => undefined),
      timeout(2000),
    ])
    // Звичайний fetch, а не клієнт Supabase: збій журналу не має писати в журнал.
    await fetch(`${url}/functions/v1/log-error`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(onlyClean(input, record.page)),
    })
  } catch {
    // Повідомляти нікому: журнал недоступний.
  }
}

/** Сервер очищує сам, але зайвого не надсилаємо вже звідси. */
function onlyClean(input: ErrorInput, page: string): ErrorInput {
  return input.kind === 'page'
    ? { ...input, page, message: cleanText(input.message) }
    : { ...input, page }
}

export function reportPageError(error: unknown) {
  const { name, message, stack } =
    error instanceof Error ? error : new Error(typeof error)
  void report({
    kind: 'page',
    name,
    message,
    place: errorPlace(stack ?? '', window.location.origin),
  })
}

/** status 0 — сервер не відповів. */
export function reportRequest(
  method: string,
  address: string,
  status: number,
  code = '',
) {
  void report({
    kind: 'request',
    method,
    target: requestTarget(address),
    status,
    code,
  })
}

/** Записує збій, якщо це не звичайна відмова. answer має бути копією. */
export async function reportAnswer(
  method: string,
  address: string,
  answer: Response,
) {
  const body: unknown = await answer.json().catch(() => null)
  if (isOrdinaryRefusal(requestTarget(address), answer.status, body)) return
  reportRequest(method, address, answer.status, answerCode(body))
}

/** Помилки поза React: у кнопках, таймерах, запитах. */
export function watchErrors() {
  const watch = (error: unknown) => {
    // Розширення браузера ламаються й на нашій сторінці: це не наш збій.
    if (
      error instanceof Error &&
      error.name !== 'AbortError' &&
      errorPlace(error.stack ?? '', window.location.origin)
    )
      reportPageError(error)
  }
  window.addEventListener('error', (event) => watch(event.error))
  window.addEventListener('unhandledrejection', (event) => watch(event.reason))
}
