import { lazy, Suspense } from 'react'
import { Button } from '../../components/ui/Button'
import type { Role } from '../auth/authContext'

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
const failed = () => ({ default: LoadFailed })

// Календар важкий: завантажуємо його, лише коли відкрили сторінку.
const pages = {
  admin: lazy(() =>
    import('../../pages/AdminCalendarPage').then(
      ({ AdminCalendarPage }) => ({ default: AdminCalendarPage }),
      failed,
    ),
  ),
  teacher: lazy(() =>
    import('../../pages/TeacherCalendarPage').then(
      ({ TeacherCalendarPage }) => ({ default: TeacherCalendarPage }),
      failed,
    ),
  ),
  student: lazy(() =>
    import('../../pages/StudentCalendarPage').then(
      ({ StudentCalendarPage }) => ({ default: StudentCalendarPage }),
      failed,
    ),
  ),
}

export function LazyCalendar({ role }: { role: Role }) {
  const Page = pages[role]
  return (
    <Suspense fallback={<p role="status">Завантаження…</p>}>
      <Page />
    </Suspense>
  )
}
