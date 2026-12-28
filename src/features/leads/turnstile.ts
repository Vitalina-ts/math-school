/*
 * Cloudflare Turnstile: перевірка, що заявку надсилає людина.
 * Відвідувач нічого не бачить, доки Cloudflare не попросить підтвердження.
 * https://developers.cloudflare.com/turnstile/
 */
type TurnstileApi = {
  render: (container: HTMLElement, options: object) => string
  execute: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

/** Turnstile не відповів через звʼязок, а не тому, що не підтвердив людину. */
export class ConnectionError extends Error {}

let loading: Promise<TurnstileApi> | undefined

export function loadTurnstile() {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new ConnectionError())
    }
    script.onerror = () => {
      // Наступна спроба завантажить скрипт знову.
      loading = undefined
      script.remove()
      reject(new ConnectionError())
    }
    document.head.append(script)
  })
  return loading
}

/** Одноразове підтвердження. Для кожного надсилання потрібне нове. */
export async function getTurnstileToken(
  container: HTMLElement,
  siteKey: string,
) {
  let widgetId: string | undefined
  let loseConnection = () => {}
  const connectionLost = new Promise<never>((_resolve, reject) => {
    loseConnection = () => reject(new ConnectionError())
  })
  window.addEventListener('offline', loseConnection)
  // Немає жодної відповіді: звʼязок є лише на вигляд.
  const timer = window.setTimeout(loseConnection, 30_000)

  try {
    const turnstile = await Promise.race([loadTurnstile(), connectionLost])
    const confirmed = new Promise<string>((resolve, reject) => {
      const refuse = () => reject(new Error('turnstile'))
      widgetId = turnstile.render(container, {
        sitekey: siteKey,
        language: 'uk',
        size: 'flexible',
        execution: 'execute',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': (code: unknown) => {
          // 200500: не завантажилося вікно самої перевірки.
          if (!navigator.onLine || String(code) === '200500') loseConnection()
          else refuse()
          return true
        },
        'timeout-callback': refuse,
        'unsupported-callback': refuse,
        // Людина побачила завдання: не обмежуємо її своїм таймером.
        'before-interactive-callback': () => window.clearTimeout(timer),
      })
      turnstile.execute(widgetId)
    })
    return await Promise.race([confirmed, connectionLost])
  } finally {
    window.clearTimeout(timer)
    window.removeEventListener('offline', loseConnection)
    if (widgetId) window.turnstile?.remove(widgetId)
  }
}
