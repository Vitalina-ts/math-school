import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { formatPeriod, toKyivFields } from '../../lib/dates'
import { homeworkLink } from '../homework/homeworkStyles'
import { fetchPlannedLessons, type Lesson } from '../lessons/lessons'
import { offReason, type Schedule } from './workingHours'

type Props = { schedule: Schedule; teacherId?: string }

/** Майбутні уроки, які не вкладаються у збережені години. */
export function OutsideLessons({ schedule, teacherId }: Props) {
  // undefined — завантажуються, null — не вдалося.
  const [lessons, setLessons] = useState<Lesson[] | null>()
  const [attempt, setAttempt] = useState(0)

  // Після кожної зміни годин перечитуємо й уроки: їх могли перенести.
  useEffect(() => {
    let current = true
    void fetchPlannedLessons(teacherId).then((found) => {
      if (current) setLessons(found)
    })
    return () => {
      current = false
    }
  }, [teacherId, schedule, attempt])

  const outside = lessons?.filter(({ starts_at, ends_at }) =>
    offReason(schedule, starts_at, ends_at),
  )
  const calendar = (lesson: Lesson) => {
    const date = toKyivFields(lesson.starts_at).date
    return teacherId
      ? `/admin/calendar?teacher=${teacherId}&date=${date}`
      : `/teacher/calendar?date=${date}`
  }

  return (
    <section
      aria-labelledby="outside"
      className="rounded-14 border-2 border-line bg-white p-4 md:p-6"
    >
      <h2 id="outside" className="text-h3">
        Уроки поза робочими годинами
        {outside && outside.length > 0 && ` (${outside.length})`}
      </h2>
      {lessons === undefined && (
        <p role="status" className="mt-3 text-label">
          Завантаження…
        </p>
      )}
      {lessons === null && (
        <div role="alert" className="mt-3 text-label">
          <p className="mb-3">
            Не вдалося перевірити уроки. Перевірте інтернет.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setLessons(undefined)
              setAttempt(attempt + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {outside?.length === 0 && (
        <p className="mt-3 text-label">Таких майбутніх уроків немає.</p>
      )}
      {outside && outside.length > 0 && (
        <>
          <p className="mt-1 text-label text-dim">
            Вони лишаються в календарі. Якщо треба, перенесіть їх самі.
          </p>
          <ul className="mt-3">
            {outside.map((lesson) => (
              <li
                key={lesson.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line py-2.5 text-label"
              >
                <span className="min-w-0 flex-[1_1_14rem]">
                  <b className="wrap-anywhere">{lesson.name}</b>
                  <br />
                  {formatPeriod(lesson.starts_at, lesson.ends_at)}
                </span>
                <Link to={calendar(lesson)} className={homeworkLink}>
                  Відкрити календар
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
