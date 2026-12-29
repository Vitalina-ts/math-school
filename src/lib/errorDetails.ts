/** Куди звертався сайт: таблиця, функція або сховище. Параметри відкидаємо. */
export function requestTarget(url: string) {
  const [service, , ...rest] = new URL(url).pathname.split('/').filter(Boolean)
  if (service === 'rest') return rest.slice(0, 2).join('/')
  // У шляху файлу є ідентифікатор роботи.
  if (service === 'storage') return 'storage'
  return `${service}/${rest[0] ?? ''}`
}

/** Невідома адреса в посиланні, зайнятий час, завершений вхід. */
const ordinaryCodes = ['22P02', '23P01', 'PGRST301', 'PGRST303']

export const answerCode = (body: unknown) => {
  const code = (body as { code?: unknown } | null)?.code
  return typeof code === 'string' ? code : ''
}

/**
 * Чи це звичайна відмова, а не збій: неправильний пароль, зайнятий час.
 * Свої відмови база пише українською, технічні помилки — англійською.
 */
export function isOrdinaryRefusal(
  target: string,
  status: number,
  body: unknown,
) {
  if (status >= 500) return false
  if (target.startsWith('auth/')) return true
  // 404 — функцію не опубліковано.
  if (target.startsWith('functions/')) return status !== 404
  const message = (body as { message?: unknown } | null)?.message
  return (
    ordinaryCodes.includes(answerCode(body)) ||
    (typeof message === 'string' && /[а-яіїєґ]/i.test(message))
  )
}

/** Файл і рядок нашого коду, де сталася помилка. Порожньо — код не наш. */
export function errorPlace(stack: string, origin: string) {
  for (const line of stack.split('\n')) {
    // Перший рядок у Chrome — сам текст помилки, його не читаємо.
    if (!/^\s*at |@/.test(line) || !line.includes(`${origin}/`)) continue
    const place = /\/([\w-]+\.(?:js|mjs|ts|tsx))(?:\?[^:\s]*)?(:\d+:\d+)/.exec(
      line,
    )
    if (place) return place[1] + place[2]
  }
  return ''
}
