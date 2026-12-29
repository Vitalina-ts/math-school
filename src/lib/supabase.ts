import { createClient } from '@supabase/supabase-js'
import { reportAnswer, reportRequest, setTokenReader } from './errorReport'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/**
 * Клієнт Supabase повторює невдале читання ще 7 секунд. Без інтернету це
 * марно: AbortError зупиняє повтори, і сторінка одразу каже, що робити.
 * Збої сервера записуємо в журнал помилок.
 */
const fetchOrStop: typeof fetch = async (input, init) => {
  const address = input instanceof Request ? input.url : String(input)
  const method = init?.method ?? 'GET'
  try {
    const answer = await fetch(input, init)
    if (!answer.ok) void reportAnswer(method, address, answer.clone())
    return answer
  } catch (error) {
    if (navigator.onLine) {
      if (!init?.signal?.aborted) reportRequest(method, address, 0)
      throw error
    }
    throw new DOMException('Немає інтернету', 'AbortError')
  }
}

/** null, доки змінні середовища не задано: решта сайту має працювати й без бази. */
export const supabase =
  url && key ? createClient(url, key, { global: { fetch: fetchOrStop } }) : null

setTokenReader(
  async () => (await supabase?.auth.getSession())?.data.session?.access_token,
)

/** Для завантаження файлів із показом ходу: клієнт Supabase цього не вміє. */
export const supabaseUrl = url ?? ''
export const supabaseKey = key ?? ''
