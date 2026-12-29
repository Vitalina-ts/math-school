import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { dayName, formatTimes } from '../../lib/dates'
import { JoinLink } from './JoinLink'
import { fetchNextLesson, type Lesson, type LessonScope } from './lessons'

const scopes: Record<Props['role'], LessonScope> = {
  student: { teacherNames: 'mine' },
  teacher: { onlyOwn: true },
}
const minute = 60_000

type Props = {
  role: 'student' | 'teacher'
  /** Інше число — завантажити урок знову. */
  version?: number
  /** Кнопка поруч із «Приєднатися». */
  action?: (lesson: Lesson) => ReactNode
}

/**
 * Найближчий урок. Перевіряє розклад щохвилини, після повернення на вкладку й
 * одразу, коли урок закінчився, тож сторінку оновлювати не треба.
 */
export function NextLesson({ role, version = 0, action }: Props) {
  // undefined — завантажується, null — не вдалося.
  const [found, setFound] = useState<{ lesson?: Lesson } | null>()
  const [now, setNow] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let last = 0
    let timer: number | undefined
    const isOver = (lesson?: Lesson) =>
      lesson !== undefined && Date.parse(lesson.ends_at) <= Date.now()

    async function check() {
      const id = ++last
      window.clearTimeout(timer)
      const lesson = await fetchNextLesson(scopes[role])
      // Компонент закрито або вже пішов новіший запит.
      if (id !== last) return
      setNow(Date.now())
      // Без інтернету лишаємо відомий урок, доки він не закінчиться.
      setFound((before) =>
        lesson !== null
          ? { lesson }
          : before && !isOver(before.lesson)
            ? before
            : null,
      )
      const left = lesson ? Date.parse(lesson.ends_at) - Date.now() : minute
      timer = window.setTimeout(
        () => void check(),
        Math.min(minute, Math.max(1000, left)),
      )
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }

    void check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      last = -1
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [role, attempt, version])

  if (found === undefined) return <p role="status">Завантаження…</p>
  if (found === null) {
    return (
      <div role="alert">
        <p className="mb-4">
          Не вдалося завантажити найближчий урок. Перевірте інтернет.
        </p>
        <Button
          onClick={() => {
            setFound(undefined)
            setAttempt(attempt + 1)
          }}
        >
          Спробувати ще раз
        </Button>
      </div>
    )
  }

  const { lesson } = found
  if (!lesson) {
    return (
      <section className="rounded-14 border-2 border-line bg-white p-5 md:p-7">
        <h2 className="text-h3">Запланованих уроків немає</h2>
        <p className="mt-2 text-label">
          {role === 'student'
            ? 'Коли викладач додасть урок, він зʼявиться тут.'
            : 'Додайте урок у календарі, і він зʼявиться тут.'}
        </p>
        <Link
          to="calendar"
          className="mt-2 inline-flex min-h-11 items-center text-label font-bold text-blue underline"
        >
          Відкрити календар
        </Link>
      </section>
    )
  }

  const who = role === 'student' ? lesson.teacher : lesson.name
  return (
    <section
      aria-labelledby="next-lesson"
      className="max-w-2xl rounded-14 bg-blue p-5 text-white md:p-7"
    >
      <h2 id="next-lesson" className="text-label font-medium">
        Найближчий урок: {dayName(lesson.starts_at, new Date(now))}
      </h2>
      <p className="mt-1 font-heading text-h2">
        {formatTimes(lesson.starts_at, lesson.ends_at)}
      </p>
      {who && <p className="mt-2 font-bold wrap-anywhere">{who}</p>}
      {lesson.topic && (
        <p className="mt-1 line-clamp-3 wrap-anywhere">{lesson.topic}</p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {lesson.url ? (
          <JoinLink url={lesson.url} variant="accent" />
        ) : (
          <p className="text-label">Посилання на урок ще не додано.</p>
        )}
        {action?.(lesson)}
      </div>
    </section>
  )
}
