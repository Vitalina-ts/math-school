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

let loading: Promise<TurnstileApi> | undefined

export function loadTurnstile() {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new Error('turnstile'))
    }
    script.onerror = () => {
      // Наступна спроба завантажить скрипт знову.
      loading = undefined
      script.remove()
      reject(new Error('turnstile'))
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
  const turnstile = await loadTurnstile()
  let widgetId: string | undefined
  let timer: number | undefined
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => {
        reject(new Error('turnstile'))
        return true
      }
      timer = window.setTimeout(fail, 30_000)
      widgetId = turnstile.render(container, {
        sitekey: siteKey,
        language: 'uk',
        size: 'flexible',
        execution: 'execute',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': fail,
        'timeout-callback': fail,
        'unsupported-callback': fail,
        // Людина побачила завдання: не обмежуємо її своїм таймером.
        'before-interactive-callback': () => window.clearTimeout(timer),
      })
      turnstile.execute(widgetId)
    })
  } finally {
    window.clearTimeout(timer)
    if (widgetId) turnstile.remove(widgetId)
  }
}
