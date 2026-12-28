import { lazy, Suspense } from 'react'
import { Button } from '../../components/ui/Button'

function LoadFailed() {
  return (
    <div role="alert">
      <p className="mb-4">
        Не вдалося завантажити календар. Перевірте інтернет.
      </p>
      <Button onClick={() => window.location.reload()}>Оновити сторінку</Button>
    </div>
  )
}

// Календар важкий: завантажуємо його, лише коли відкрили сторінку.
const TeacherCalendar = lazy(() =>
  import('../../pages/TeacherCalendarPage').then(
    ({ TeacherCalendarPage }) => ({ default: TeacherCalendarPage }),
    () => ({ default: LoadFailed }),
  ),
)

export function LazyTeacherCalendar() {
  return (
    <Suspense fallback={<p role="status">Завантаження…</p>}>
      <TeacherCalendar />
    </Suspense>
  )
}
