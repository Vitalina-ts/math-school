import { Button } from '../ui/Button'

/** Завантаження та відмова однакові в обох списках. */
export function LibraryState({
  state,
  onRetry,
}: {
  state: 'loading' | 'failed'
  onRetry: () => void
}) {
  if (state === 'loading') return <p role="status">Завантаження…</p>
  return (
    <div className="grid justify-items-start gap-4">
      <p role="alert">
        Браузер не дає зберігати дані. Дозвольте їх у налаштуваннях приватності
        або відкрийте сайт у звичайному вікні.
      </p>
      <Button onClick={onRetry}>Спробувати ще раз</Button>
    </div>
  )
}
