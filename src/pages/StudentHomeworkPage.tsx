import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { useToast } from '../components/ui/Toast'
import {
  cleanAbandonedHomeworkUploads,
  type HomeworkFile,
} from '../features/homework/homework'
import { homeworkLink } from '../features/homework/homeworkStyles'
import {
  getMyWork,
  getMyWorks,
  type WorkDetails,
  type WorkRow,
} from '../features/homework/studentHomework'
import { SubmitWork } from '../features/homework/SubmitWork'
import { WorkBadges, WorkCard } from '../features/homework/WorkCard'
import {
  canSubmit,
  worksToDo,
  worksWith,
} from '../features/homework/workStatus'
import { MaterialButtons } from '../features/library/MaterialButtons'
import { formatDateTime } from '../lib/dates'
import { openHomeworkFile } from '../lib/homeworkFiles'

export function StudentHomeworkPage() {
  // undefined — завантажується, null — не вдалося.
  const [works, setWorks] = useState<WorkRow[] | null>()

  useEffect(() => {
    let active = true
    void getMyWorks().then((rows) => {
      if (active) setWorks(rows)
    })
    void cleanAbandonedHomeworkUploads()
    return () => {
      active = false
    }
  }, [])

  const sections = works && [
    {
      title: 'Треба зробити',
      empty: 'Усе зроблено. Нові завдання зʼявляться тут.',
      rows: worksToDo(works),
    },
    {
      title: 'Надіслані',
      empty: 'Робіт на перевірці немає.',
      rows: worksWith(works, 'submitted'),
    },
    {
      title: 'Перевірені',
      empty: 'Перевірених робіт ще немає.',
      rows: worksWith(works, 'reviewed'),
    },
  ]

  return (
    <>
      <h1 className="font-heading text-h2">Домашні завдання</h1>
      {works === undefined && (
        <p role="status" className="mt-5">
          Завантажуємо завдання…
        </p>
      )}
      {works === null && (
        <div role="alert" className="mt-5 grid justify-items-start gap-3">
          <p>Не вдалося завантажити завдання. Перевір інтернет.</p>
          <Button
            onClick={() => {
              setWorks(undefined)
              void getMyWorks().then(setWorks)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {works?.length === 0 && (
        <p className="mt-5 text-dim">
          Завдань ще немає. Коли викладач задасть домашнє, воно зʼявиться тут.
        </p>
      )}
      {works?.length
        ? sections?.map(({ title, empty, rows }) => (
            <section key={title} className="mt-7">
              <h2 className="mb-3 text-h3">
                {title}
                {rows.length > 0 && ` (${rows.length})`}
              </h2>
              {rows.length ? (
                <ul className="grid gap-3">
                  {rows.map((work) => (
                    <WorkCard key={work.id} work={work} />
                  ))}
                </ul>
              ) : (
                <p className="text-dim">{empty}</p>
              )}
            </section>
          ))
        : null}
    </>
  )
}

export function StudentWorkPage() {
  const { workId = '' } = useParams()
  return <Work key={workId} id={workId} />
}

function Work({ id }: { id: string }) {
  const [work, setWork] = useState<WorkDetails | 'missing' | null>()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const toast = useToast()

  useEffect(() => {
    let active = true
    void getMyWork(id).then((found) => {
      if (active) setWork(found)
    })
    return () => {
      active = false
    }
  }, [id])

  const back = (
    <Link to="/student/homework" className={`${homeworkLink} mb-5`}>
      До домашніх завдань
    </Link>
  )
  if (!work || work === 'missing') {
    return (
      <>
        {back}
        <h1 className="mb-4 font-heading text-h2">
          {work === 'missing' ? 'Завдання не знайдено' : 'Завдання'}
        </h1>
        {work === undefined && <p role="status">Завантажуємо завдання…</p>}
        {work === 'missing' && (
          <p>Можливо, викладач його видалив. Подивись усі завдання у списку.</p>
        )}
        {work === null && (
          <div role="alert" className="grid justify-items-start gap-3">
            <p>Не вдалося завантажити завдання. Перевір інтернет.</p>
            <Button
              onClick={() => {
                setWork(undefined)
                void getMyWork(id).then(setWork)
              }}
            >
              Спробувати ще раз
            </Button>
          </div>
        )}
      </>
    )
  }

  async function openFile(file: HomeworkFile) {
    try {
      await openHomeworkFile(file.path, file.file_name)
    } catch (error) {
      toast((error as Error).message)
    }
  }
  const fileList = (files: HomeworkFile[]) => (
    <ul className="grid justify-items-start">
      {files.map((file) => (
        <li key={file.path} className="max-w-full">
          <button
            type="button"
            onClick={() => void openFile(file)}
            className="min-h-11 cursor-pointer text-left text-label font-bold wrap-anywhere text-blue underline"
          >
            {file.file_name}
          </button>
        </li>
      ))}
    </ul>
  )

  const task = work.assignments
  const last = work.submission_attempts.at(-1)
  const open = canSubmit(work.status)

  return (
    <>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="min-w-0 font-heading text-h2 wrap-anywhere outline-none"
        >
          {task.title}
        </h1>
        <WorkBadges work={work} />
      </div>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5">
          {work.status === 'returned' && last?.teacher_comment && (
            <section className="rounded-14 border-2 border-redt bg-white p-4 sm:p-6">
              <h2 className="text-h3">Коментар викладача</h2>
              <p className="mt-2 wrap-anywhere whitespace-pre-line">
                {last.teacher_comment}
              </p>
            </section>
          )}
          {work.status === 'reviewed' && last && (
            <section className="rounded-14 border-2 border-line bg-white p-4 sm:p-6">
              <h2 className="text-h3">Оцінка</h2>
              <p className="mt-2 font-heading text-h2">{last.score} зі 100</p>
              {last.teacher_comment && (
                <p className="mt-2 wrap-anywhere whitespace-pre-line">
                  {last.teacher_comment}
                </p>
              )}
            </section>
          )}
          <section className="min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-6">
            <h2 className="text-h3">Завдання</h2>
            {task.description && (
              <p className="mt-2 wrap-anywhere whitespace-pre-line">
                {task.description}
              </p>
            )}
            <dl className="mt-3 text-label">
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t-2 border-line py-3">
                <dt>Здати до</dt>
                <dd className="font-bold">
                  {task.due_at ? formatDateTime(task.due_at) : 'Без терміну'}
                </dd>
              </div>
              {task.link_url && (
                <div className="border-t-2 border-line py-3">
                  <dt>Посилання</dt>
                  <dd>
                    <a
                      href={task.link_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-bold wrap-anywhere text-blue underline"
                    >
                      {task.link_url}
                    </a>
                  </dd>
                </div>
              )}
              {task.assignment_files.length > 0 && (
                <div className="border-t-2 border-line pt-3">
                  <dt>Файли</dt>
                  <dd>{fileList(task.assignment_files)}</dd>
                </div>
              )}
              {task.assignment_materials.length > 0 && (
                <div className="border-t-2 border-line pt-3">
                  <dt>Матеріали</dt>
                  <dd>
                    <ul className="mt-2 grid gap-4">
                      {task.assignment_materials.map(({ materials }) => (
                        <li key={materials.id} className="grid gap-2">
                          <span className="font-bold wrap-anywhere">
                            {materials.title}
                          </span>
                          <MaterialButtons material={materials} />
                        </li>
                      ))}
                    </ul>
                  </dd>
                </div>
              )}
            </dl>
          </section>
          {last && (
            <section className="min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-6">
              <h2 className="text-h3">
                {open ? 'Попередня спроба' : 'Надіслана робота'}
              </h2>
              <p className="mt-2 text-label text-dim">
                Надіслано: {formatDateTime(last.submitted_at)}
              </p>
              {last.student_comment && (
                <p className="mt-2 wrap-anywhere whitespace-pre-line">
                  {last.student_comment}
                </p>
              )}
              {fileList(
                [...last.submission_files].sort(
                  (a, b) => a.position - b.position,
                ),
              )}
            </section>
          )}
          {open && (
            <SubmitWork
              workId={work.id}
              again={work.status === 'returned'}
              onSent={() => {
                toast('Роботу надіслано.')
                setWork(undefined)
                void getMyWork(id).then((found) => {
                  setWork(found)
                  // Форма зникла: фокус має бути десь на сторінці.
                  requestAnimationFrame(() => titleRef.current?.focus())
                })
              }}
            />
          )}
        </div>
        {open && (
          <aside className="rounded-14 bg-yel/40 p-4 sm:p-5">
            <h2 className="text-h3">Щоб фото було чітким</h2>
            <ul className="mt-2 grid gap-2 text-label">
              <li>Поклади зошит на рівну поверхню біля світла.</li>
              <li>Знімай усю сторінку, без пальців і тіні.</li>
              <li>Перевір, що приклади читаються.</li>
            </ul>
          </aside>
        )}
      </div>
    </>
  )
}
