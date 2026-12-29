import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { AverageScore } from '../features/homework/AverageScore'
import { NearestWorks } from '../features/homework/NearestWorks'
import type { Lesson } from '../features/lessons/lessons'
import { NextLesson } from '../features/lessons/NextLesson'
import { RequestCard } from '../features/reschedule/RequestCard'
import { RescheduleForm } from '../features/reschedule/RescheduleForm'
import { canAsk } from '../features/reschedule/rescheduleRules'
import { useRequests } from '../features/reschedule/useRequests'

type Moving = {
  lesson: { id: string; starts_at: string; ends_at: string }
  answerTo?: string
}

/** Головна учня та викладача. */
export function CabinetHomePage({ role }: { role: 'student' | 'teacher' }) {
  const { requests, reload, retry } = useRequests(role)
  const [moving, setMoving] = useState<Moving>()
  // Урок перенесли: найближчий треба завантажити знову.
  const [moves, setMoves] = useState(0)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // Картка чи вікно зникли, тож фокус переходить на заголовок. Саме в ефекті:
  // доки вікно відкрите, сторінка під ним фокуса не прийме.
  const [finished, setFinished] = useState(0)
  useEffect(() => {
    if (finished) titleRef.current?.focus()
  }, [finished])

  function finish(moved: boolean) {
    setFinished((value) => value + 1)
    reload()
    if (moved) setMoves((value) => value + 1)
  }

  const askButton = (lesson: Lesson) =>
    requests &&
    canAsk(lesson) === 'yes' &&
    !requests.some(({ lesson_id }) => lesson_id === lesson.id) && (
      <Button variant="outline" onClick={() => setMoving({ lesson })}>
        Попросити перенести
      </Button>
    )

  return (
    <>
      <h1 ref={titleRef} tabIndex={-1} className="mb-6 font-heading text-h2">
        Головна
      </h1>
      <NextLesson
        role={role}
        version={moves}
        action={role === 'student' ? askButton : undefined}
      />
      {/* Учневі порожній розділ не показуємо: запитів у нього майже не буває. */}
      {(role === 'teacher' || requests === null || !!requests?.length) && (
        <section aria-labelledby="requests" className="mt-8 max-w-2xl">
          <h2 id="requests" className="mb-4 text-h3">
            Запити на перенесення
          </h2>
          {requests === undefined && <p role="status">Завантаження…</p>}
          {requests === null && (
            <div role="alert">
              <p className="mb-4">
                Не вдалося завантажити запити. Перевірте інтернет.
              </p>
              <Button onClick={retry}>Спробувати ще раз</Button>
            </div>
          )}
          {requests?.length === 0 && <p className="text-dim">Запитів немає.</p>}
          {!!requests?.length && (
            <ul className="grid gap-3">
              {requests.map((request) => (
                <li key={request.id}>
                  <RequestCard
                    request={request}
                    onDone={finish}
                    onOther={() =>
                      setMoving({
                        lesson: {
                          id: request.lesson_id,
                          starts_at: request.old_starts_at,
                          ends_at: request.old_ends_at,
                        },
                        answerTo: request.id,
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {role === 'student' && (
        <>
          <AverageScore />
          <NearestWorks />
        </>
      )}
      {moving && (
        <RescheduleForm
          {...moving}
          role={role}
          onClose={() => setMoving(undefined)}
          onSaved={() => {
            setMoving(undefined)
            finish(false)
          }}
        />
      )}
    </>
  )
}
