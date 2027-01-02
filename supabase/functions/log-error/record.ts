/**
 * Що потрапляє в журнал помилок. Очищення спільне для сайту й сервера: сайт не
 * надсилає зайвого, а сервер не вірить сайту.
 *
 * Текст помилки може містити будь-що, зокрема імʼя чи пошту. Тому не шукаємо
 * заборонене, а лишаємо тільки відоме: слова зі списку technicalWords. Решта
 * стає трьома крапками. Знайти помилку допомагає місце в коді.
 */

export type ErrorInput = { page: string; version: string } & (
  | { kind: 'page'; name: string; message: string; place: string }
  | {
      kind: 'request'
      method: string
      target: string
      /** 0 — сервер не відповів. */
      status: number
      code: string
    }
)

export type ErrorRecord = {
  kind: 'page' | 'request'
  page: string
  version: string
  message: string
}

const words = (text: string) => new Set(text.trim().split(/\s+/))

/** Частини адрес сайту. Нову адресу додайте сюди, інакше в журналі буде «:id». */
const pageSegments = words(`
  about components styles privacy login forgot-password new-password
  admin teacher student leads students teachers groups calendar homework results
  errors notifications hours library materials payments site new
  edit play demo games resources
`)

const errorNames = words(`
  Error TypeError RangeError ReferenceError SyntaxError URIError EvalError
  AggregateError InternalError DOMException NotFoundError NetworkError
  QuotaExceededError SecurityError InvalidStateError NotAllowedError
  NotSupportedError NotReadableError DataCloneError EncodingError TimeoutError
  HierarchyRequestError InvalidCharacterError AuthRetryableFetchError
`)

/** Слова з повідомлень браузерів і React. Імен серед них бути не повинно. */
const technicalWords = words(`
  a access accessing after already an and any argument arguments array as assign
  assignment async at await be been before body boolean bound browser by call
  callback called cannot changed child class click component const constant
  constructor context convert create css current data database decode defined
  delete destructure destructured document does dom duplicate during dynamically
  element empty encoded end error evaluating event exceeded execute expected
  expression failed fetch fewer file first for found from function get getter
  hook hooks hydration identifier import imported in index infinite initial
  initialization inside instance invalid invariant is it item iterable iterator
  json key large lazy length limits limit load loaded loading loop malformed
  map maximum message method minified missing mode module more mutation network
  new no node non-iterable not null number object of on one only operation
  option or out outside parameter parse parsing pattern preload promise
  properties property provider quota range react read reading reached recursion
  removed render rendered rendering request required resize response result
  return returned root runtime script server set setter side size stack state
  string stylesheet suspended symbol target text that the then this time timed
  to token too type unable undefined unexpected uncaught unhandled unknown
  update updating url valid value values variable was when while window with
  without property's insertbefore removechild appendchild foreach tostring
  resizeobserver localstorage sessionstorage indexeddb
`)

const maxText = 200
const gap = '…'

function cleanWord(word: string) {
  const [, core, end] = /^[^\p{L}\p{N}#]*(.*?)([.,:;]?)[^\p{L}\p{N}]*$/u.exec(
    word,
  ) ?? ['', '', '']
  // Номер помилки React, наприклад #418.
  if (/^#\d{1,3}$/.test(core)) return core + end
  return technicalWords.has(core.toLowerCase()) ? core + end : gap
}

export function cleanText(text: string) {
  return text
    .slice(0, 1000)
    .split(/\s+/)
    .filter(Boolean)
    .map(cleanWord)
    .filter((word, index, all) => word !== gap || all[index - 1] !== gap)
    .join(' ')
    .slice(0, maxText)
}

/** /admin/students/1f3a…?q=Іван → /admin/students/:id */
export function cleanPage(path: string) {
  const parts = path
    .split(/[?#]/)[0]
    .split('/')
    .filter(Boolean)
    .slice(0, 6)
    .map((part) => (pageSegments.has(part) ? part : ':id'))
  return `/${parts.join('/')}`
}

const matching = (value: unknown, pattern: RegExp) =>
  typeof value === 'string' && pattern.test(value) ? value : ''

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** null — це не схоже на запис про помилку. */
export function cleanRecord(input: unknown): ErrorRecord | null {
  if (typeof input !== 'object' || input === null) return null
  const raw = input as Record<string, unknown>
  if (typeof raw.page !== 'string') return null
  const common = {
    page: cleanPage(raw.page),
    version: matching(raw.version, /^[0-9a-f]{7}$/) || 'dev',
  }

  if (raw.kind === 'page') {
    const name = errorNames.has(text(raw.name)) ? text(raw.name) : 'Error'
    const place = matching(
      raw.place,
      /^[\w-]{1,60}\.(js|mjs|ts|tsx):\d{1,7}(:\d{1,7})?$/,
    )
    const message = [`${name}:`, cleanText(text(raw.message)) || gap]
    if (place) message.push(`(${place})`)
    return { ...common, kind: 'page', message: message.join(' ') }
  }

  if (raw.kind === 'request') {
    const { status } = raw
    if (
      typeof status !== 'number' ||
      !Number.isInteger(status) ||
      status < 0 ||
      status > 599
    )
      return null
    const method =
      matching(raw.method, /^(GET|HEAD|POST|PATCH|PUT|DELETE)$/) || 'GET'
    const target =
      matching(raw.target, /^((rpc|auth|functions)\/)?[a-z_-]{1,63}$/) || gap
    // Код бази або PostgREST. Довший набір цифр може бути телефоном.
    const code = matching(raw.code, /^(PGRST[0-9A-Z]{1,3}|[0-9A-Z]{5})$/)
    const answer = status === 0 ? 'немає відповіді' : `відповідь ${status}`
    return {
      ...common,
      kind: 'request',
      message: `${method} ${target}: ${answer}${code && `, код ${code}`}`,
    }
  }
  return null
}
