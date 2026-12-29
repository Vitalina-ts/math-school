import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { Tabs } from '../components/ui/Tabs'
import { useToast } from '../components/ui/Toast'
import { FormMessage } from '../features/auth/FormMessage'
import {
  cleanAbandonedHomeworkUploads,
  deleteHomework,
  type HomeworkRow,
} from '../features/homework/homework'
import { HomeworkForm } from '../features/homework/HomeworkForm'
import { homeworkLink } from '../features/homework/homeworkStyles'
import {
  byAssignment,
  handled,
  toReview,
} from '../features/homework/reviewLists'
import { lastAttempt } from '../features/homework/score'
import {
  studentName,
  useReviews,
  type TeacherWork,
} from '../features/homework/teacherReviews'
import { isOverdue } from '../features/homework/workStatus'
import { formatDateTime } from '../lib/dates'

const cardClass =
  'flex flex-wrap items-center justify-between gap-3 rounded-14 border-2 border-line bg-white p-4'

function WorkList({ works, empty }: { works: TeacherWork[]; empty: string }) {
  if (!works.length) return <p className="text-dim">{empty}</p>
  return (
    <ul className="grid gap-3">
      {works.map((work) => {
        const last = lastAttempt(work.submission_attempts)
        const waiting = work.status === 'submitted'
        return (
          <li key={work.id} className={cardClass}>
            <div className="min-w-0">
              <h2 className="text-lead font-bold wrap-anywhere">
                {studentName(work)}
              </h2>
              <p className="wrap-anywhere">{work.assignments.title}</p>
              {last && (
                <p className="text-small text-dim">
                  {waiting || !last.reviewed_at
                    ? `Здано: ${formatDateTime(last.submitted_at)}`
                    : `${work.status === 'returned' ? 'Повернуто' : 'Перевірено'}: ${formatDateTime(last.reviewed_at)}`}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {work.status === 'reviewed' && (
                <p className="font-heading text-h3">{last?.score} зі 100</p>
              )}
              <Link
                to={work.id}
                className={homeworkLink}
                aria-label={`${waiting ? 'Перевірити' : 'Переглянути'}: ${studentName(work)}, «${work.assignments.title}»`}
              >
                {waiting ? 'Перевірити' : 'Переглянути'}
              </Link>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function TeacherHomeworkPage() {
  const { homework, reload } = useReviews()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<HomeworkRow>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const toast = useToast()

  useEffect(() => {
    void cleanAbandonedHomeworkUploads()
  }, [])

  async function removeTask() {
    if (!selected || busy) return
    setBusy(true)
    setError(undefined)
    try {
      const cleaned = await deleteHomework(selected.id)
      setSelected(undefined)
      toast(
        cleaned
          ? 'Завдання видалено.'
          : 'Завдання видалено. Файли ще очікують на очищення.',
      )
      await reload()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function assignedList(works: TeacherWork[], tasks: HomeworkRow[]) {
    if (!works.length)
      return <p className="text-dim">Завдань, які ще не здали, немає.</p>
    return (
      <ul className="grid gap-3">
        {byAssignment(works).map((group) => {
          const [work] = group
          const task = tasks.find(({ id }) => id === work.assignment_id)
          const { title, due_at } = work.assignments
          const names = group.map(studentName).join(', ')
          return (
            <li key={work.assignment_id} className={cardClass}>
              <div className="min-w-0">
                <h2 className="text-lead font-bold wrap-anywhere">{title}</h2>
                {task?.recipient && task.recipient !== names && (
                  <p className="wrap-anywhere">{task.recipient}</p>
                )}
                <p className="wrap-anywhere text-dim">Ще не здали: {names}</p>
                <p className="mb-1 text-small text-dim">
                  {due_at
                    ? `Здати до: ${formatDateTime(due_at)}`
                    : 'Без терміну'}
                </p>
                {isOverdue(work) && <Badge tone="peach">Прострочено</Badge>}
              </div>
              {task?.editable && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`${task.id}/edit`}
                    className={homeworkLink}
                    aria-label={`Змінити «${title}»`}
                  >
                    Змінити
                  </Link>
                  <Button
                    variant="danger"
                    aria-label={`Видалити «${title}»`}
                    onClick={() => {
                      setError(undefined)
                      setSelected(task)
                    }}
                  >
                    Видалити
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  function tabs() {
    if (!homework) return []
    const { works, tasks } = homework
    const waiting = toReview(works)
    const assigned = works.filter(({ status }) => status === 'assigned')
    const returned = handled(works, 'returned')
    const reviewed = handled(works, 'reviewed')
    return [
      {
        id: 'review',
        label: `На перевірку (${waiting.length})`,
        content: <WorkList works={waiting} empty="Робіт на перевірку немає." />,
      },
      {
        id: 'assigned',
        label: `Призначені (${assigned.length})`,
        content: assignedList(assigned, tasks),
      },
      {
        id: 'returned',
        label: `На доопрацюванні (${returned.length})`,
        content: <WorkList works={returned} empty="Повернутих робіт немає." />,
      },
      {
        id: 'reviewed',
        label: `Перевірені (${reviewed.length})`,
        content: (
          <WorkList works={reviewed} empty="Перевірених робіт ще немає." />
        ),
      },
    ]
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-h2">Домашні завдання</h1>
        <Link className={homeworkLink} to="new">
          Створити завдання
        </Link>
      </header>
      {homework === undefined && <p role="status">Завантажуємо роботи…</p>}
      {homework === null && (
        <div>
          <FormMessage error="Не вдалося завантажити роботи. Перевірте інтернет." />
          <Button variant="outline" onClick={() => void reload()}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      {homework && (
        <Tabs
          label="Стан робіт"
          tabs={tabs()}
          selected={params.get('tab') ?? 'review'}
          onSelect={(tab) => setParams({ tab }, { replace: true })}
        />
      )}
      <Modal
        open={!!selected}
        title="Видалити завдання?"
        onClose={() => {
          if (!busy) setSelected(undefined)
        }}
        actions={
          <>
            <Button variant="danger" loading={busy} onClick={removeTask}>
              Видалити
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setSelected(undefined)}
            >
              Скасувати
            </Button>
          </>
        }
      >
        <p className="break-words">{selected?.title}</p>
        <FormMessage error={error} />
      </Modal>
    </div>
  )
}

export function TeacherHomeworkFormPage() {
  const { assignmentId } = useParams()
  return (
    <HomeworkForm key={assignmentId ?? 'new'} assignmentId={assignmentId} />
  )
}
