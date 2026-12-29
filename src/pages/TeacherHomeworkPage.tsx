import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { FormMessage } from '../features/auth/FormMessage'
import {
  cleanAbandonedHomeworkUploads,
  deleteHomework,
  getHomeworkList,
  type HomeworkRow,
} from '../features/homework/homework'
import { HomeworkForm } from '../features/homework/HomeworkForm'
import { formatDateTime } from '../lib/dates'

import { homeworkLink } from '../features/homework/homeworkStyles'

export function TeacherHomeworkPage() {
  const [list, setList] = useState<HomeworkRow[] | null>()
  const [selected, setSelected] = useState<HomeworkRow>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const toast = useToast()

  useEffect(() => {
    let active = true
    void getHomeworkList().then((rows) => {
      if (active) setList(rows)
    })
    void cleanAbandonedHomeworkUploads()
    return () => {
      active = false
    }
  }, [])

  async function removeTask() {
    if (!selected || busy) return
    setBusy(true)
    setError(undefined)
    try {
      const cleaned = await deleteHomework(selected.id)
      setList((rows) => rows?.filter((row) => row.id !== selected.id))
      setSelected(undefined)
      toast(
        cleaned
          ? 'Завдання видалено.'
          : 'Завдання видалено. Файли ще очікують на очищення.',
      )
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-h2">Домашні завдання</h1>
        <Link className={homeworkLink} to="new">
          Створити завдання
        </Link>
      </header>
      {list === undefined && <p role="status">Завантажуємо завдання…</p>}
      {list === null && (
        <div>
          <FormMessage error="Не вдалося завантажити завдання." />
          <Button
            variant="outline"
            onClick={() => {
              setList(undefined)
              void getHomeworkList().then(setList)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {list?.length === 0 && (
        <p className="text-dim">Ви ще не створили жодного завдання.</p>
      )}
      {list?.length ? (
        <ul className="grid gap-3">
          {list.map((task) => (
            <li
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-14 border-2 border-line bg-white p-4"
            >
              <div className="min-w-0">
                <h2 className="text-lead font-bold break-words">
                  {task.title}
                </h2>
                {task.recipient && (
                  <p className="break-words text-dim">{task.recipient}</p>
                )}
                {task.due_at && (
                  <p className="text-small text-dim">
                    Термін до {formatDateTime(task.due_at)}
                  </p>
                )}
              </div>
              {task.editable && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`${task.id}/edit`}
                    className={homeworkLink}
                    aria-label={`Змінити «${task.title}»`}
                  >
                    Змінити
                  </Link>
                  <Button
                    variant="danger"
                    aria-label={`Видалити «${task.title}»`}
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
          ))}
        </ul>
      ) : null}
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
