import { newId } from '../authoring/model.ts'

/**
 * Web Locks пускають вкладки по черзі, але наступна може ще не бачити записів
 * попередньої. Тому кожна вкладка залишає номер своєї останньої дії: у сховищі
 * та як назву замка, який тримає, доки жива. Наступна чекає на цей номер.
 * Це не транзакція: межі описано в KNOWN_ISSUES.md, № 17.
 */
const epochKey = 'math-studio:v1:epoch'
const markName = 'math-studio:v1:mark:'

const numberOf = (token: string | null) => parseInt(token ?? '', 10) || 0

export function createTabFence(waitMs = 5000) {
  let own = ''
  let release = () => {}

  return {
    /** Чи видно тут усе, що записали інші відкриті вкладки. */
    async caughtUp(storage: Storage, locks: LockManager) {
      const { held = [] } = await locks.query()
      const last = held
        .flatMap(({ name }) =>
          name?.startsWith(markName) ? [name.slice(markName.length)] : [],
        )
        .sort((a, b) => numberOf(b) - numberOf(a))[0]
      // Свої записи вкладка бачить одразу.
      if (!last || last === own) return true
      for (const end = Date.now() + waitMs; ;) {
        const seen = storage.getItem(epochKey)
        // Той самий номер з іншим хвостом — запис вкладки, якої вже немає.
        if (seen === last || numberOf(seen) > numberOf(last)) return true
        if (Date.now() > end) return false
        await new Promise((done) => setTimeout(done, 5))
      }
    },

    /** Викликати після останнього запису, ще під головним замком. */
    async publish(storage: Storage, locks: LockManager) {
      const number =
        Math.max(numberOf(storage.getItem(epochKey)), numberOf(own)) + 1
      const token = `${String(number).padStart(12, '0')}:${newId()}`
      try {
        storage.setItem(epochKey, token)
      } catch {
        return // Сховище повне: лишається сама пауза.
      }
      const before = release
      await new Promise<void>((ready) => {
        locks
          .request(markName + token, () => {
            ready()
            return new Promise<void>((done) => (release = done))
          })
          // Замка не дали: головний через це тримати не можна.
          .catch(() => ready())
      })
      own = token
      before()
    },
  }
}
