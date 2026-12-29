import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Field'
import { fetchTeachers, type Teacher } from '../features/accounts/accounts'
import {
  matchesFilters,
  readCalendarFilters,
  type CalendarFilters,
} from '../features/lessons/calendarFilters'
import { LessonCalendar } from '../features/lessons/LessonCalendar'
import {
  lessonStatuses,
  lessonTypes,
  type Lesson,
} from '../features/lessons/lessons'

export function AdminCalendarPage() {
  const [params, setParams] = useSearchParams()
  const { teacher, type, status } = readCalendarFilters(params)
  // undefined — ще завантажуються, null — не вдалося.
  const [teachers, setTeachers] = useState<Teacher[] | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void fetchTeachers().then((found) => {
      if (current) setTeachers(found)
    })
    return () => {
      current = false
    }
  }, [attempt])

  const matches = useCallback(
    (lesson: Lesson) => matchesFilters(lesson, { teacher, type, status }),
    [teacher, type, status],
  )

  function change(name: keyof CalendarFilters, value: string) {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }

  const heading = <h1 className="mb-6 font-heading text-h2">Календар школи</h1>
  if (!teachers) {
    return (
      <>
        {heading}
        {teachers === undefined ? (
          <p role="status">Завантаження…</p>
        ) : (
          <div role="alert">
            <p className="mb-4">
              Не вдалося завантажити викладачів. Перевірте інтернет.
            </p>
            <Button
              onClick={() => {
                setTeachers(undefined)
                setAttempt(attempt + 1)
              }}
            >
              Спробувати ще раз
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      {heading}
      <div className="mb-6 grid gap-4 sm:max-md:grid-cols-3 lg:grid-cols-3">
        <Select
          label="Викладач"
          value={teacher}
          onChange={(event) => change('teacher', event.target.value)}
        >
          <option value="">Усі викладачі</option>
          {teachers.map(({ id, first_name, last_name, is_active }) => (
            <option key={id} value={id}>
              {first_name} {last_name}
              {!is_active && ' (доступ вимкнено)'}
            </option>
          ))}
        </Select>
        <Select
          label="Тип уроку"
          value={type}
          onChange={(event) => change('type', event.target.value)}
        >
          <option value="">Усі типи</option>
          {Object.entries(lessonTypes).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          label="Статус"
          value={status}
          onChange={(event) => change('status', event.target.value)}
        >
          <option value="">Усі статуси</option>
          {Object.entries(lessonStatuses).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {(teacher || type || status) && (
        <div className="mb-6">
          <Button
            variant="outline"
            onClick={() => setParams({}, { replace: true })}
          >
            Скинути фільтри
          </Button>
        </div>
      )}
      <LessonCalendar
        withNotes
        canEdit
        teacherNames="join"
        show="teacher"
        matches={matches}
        teachers={teachers}
        hoursOf={teacher || undefined}
        teacherId={
          teachers.some(({ id, is_active }) => id === teacher && is_active)
            ? teacher
            : ''
        }
      />
    </>
  )
}
