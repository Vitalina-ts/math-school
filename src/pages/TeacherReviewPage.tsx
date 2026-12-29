import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useToast } from '../components/ui/Toast'
import { FileViewer } from '../features/homework/FileViewer'
import { homeworkLink } from '../features/homework/homeworkStyles'
import { ReviewForm } from '../features/homework/ReviewForm'
import { toReview } from '../features/homework/reviewLists'
import {
  getReviewWork,
  studentName,
  useReviews,
  type Review,
  type ReviewDetails,
} from '../features/homework/teacherReviews'
import { workStatuses } from '../features/homework/workStatus'
import { formatDateTime } from '../lib/dates'

const card = 'min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-5'

export function TeacherReviewPage() {
  const { workId = '' } = useParams()
  return <ReviewPage key={workId} id={workId} />
}

function ReviewPage({ id }: { id: string }) {
  // undefined — завантажується, null — не вдалося.
  const [work, setWork] = useState<ReviewDetails | 'missing' | null>()
  // Яку спробу показувати. Порожньо — останню.
  const [chosen, setChosen] = useState<string>()
  const [justSaved, setJustSaved] = useState(false)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const { homework, reload } = useReviews()
  const toast = useToast()

  useEffect(() => {
    let active = true
    void getReviewWork(id).then((found) => {
      if (active) setWork(found)
    })
    return () => {
      active = false
    }
  }, [id])
  // Форма зникла разом із кнопкою: фокус переходить до результату.
  useEffect(() => {
    if (justSaved) resultRef.current?.focus()
  }, [justSaved])

  const back = (
    <Link to="/teacher/homework" className={`${homeworkLink} mb-5`}>
      До домашніх завдань
    </Link>
  )
  if (!work || work === 'missing') {
    return (
      <>
        {back}
        <h1 className="mb-4 font-heading text-h2">
          {work === 'missing' ? 'Роботу не знайдено' : 'Робота учня'}
        </h1>
        {work === undefined && <p role="status">Завантажуємо роботу…</p>}
        {work === 'missing' && (
          <p>
            Можливо, завдання видалено або учня веде інший викладач. Усі роботи
            є у списку.
          </p>
        )}
        {work === null && (
          <div role="alert" className="grid justify-items-start gap-3">
            <p>Не вдалося завантажити роботу. Перевірте інтернет.</p>
            <Button
              onClick={() => {
                setWork(undefined)
                void getReviewWork(id).then(setWork)
              }}
            >
              Спробувати ще раз
            </Button>
          </div>
        )}
      </>
    )
  }

  const attempts = work.submission_attempts
  const last = attempts.at(-1)
  const attempt = attempts.find((one) => one.id === chosen) ?? last
  const { label, tone } = workStatuses[work.status]
  const next = homework
    ? toReview(homework.works).find((other) => other.id !== work.id)
    : undefined

  function saved(review: Review) {
    if (!work || work === 'missing' || !last) return
    setWork({
      ...work,
      status: review.result,
      submission_attempts: attempts.map((one) =>
        one.id === last.id
          ? {
              ...one,
              result: review.result,
              score: review.score,
              teacher_comment: review.comment || null,
              reviewed_at: new Date().toISOString(),
            }
          : one,
      ),
    })
    setJustSaved(true)
    toast(
      review.result === 'reviewed' ? 'Оцінку збережено.' : 'Роботу повернуто.',
    )
    void reload()
  }

  return (
    <>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-h2 wrap-anywhere">
            {studentName(work)}
          </h1>
          <p className="mt-1 text-lead wrap-anywhere">
            {work.assignments.title}
          </p>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <div className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Робота учня" className={`${card} grid gap-4`}>
          {attempts.length > 1 && (
            <div
              role="group"
              aria-label="Спроби"
              className="flex flex-wrap gap-2"
            >
              {attempts.map((one) => (
                <Button
                  key={one.id}
                  variant={one.id === attempt?.id ? 'dark' : 'soft'}
                  aria-pressed={one.id === attempt?.id}
                  onClick={() => setChosen(one.id)}
                >
                  Спроба {one.number}
                  {one.id === last?.id && ' (остання)'}
                </Button>
              ))}
            </div>
          )}
          {attempt ? (
            <>
              <div>
                <p className="text-label text-dim">
                  Здано: {formatDateTime(attempt.submitted_at)}
                </p>
                {attempt.student_comment && (
                  <p className="mt-2 wrap-anywhere whitespace-pre-line">
                    <span className="block text-label font-bold">
                      Коментар учня
                    </span>
                    {attempt.student_comment}
                  </p>
                )}
                {attempt.id !== last?.id && attempt.teacher_comment && (
                  <p className="mt-2 wrap-anywhere whitespace-pre-line">
                    <span className="block text-label font-bold">
                      Ваш коментар до цієї спроби
                    </span>
                    {attempt.teacher_comment}
                  </p>
                )}
              </div>
              <FileViewer
                key={attempt.id}
                files={[...attempt.submission_files].sort(
                  (a, b) => a.position - b.position,
                )}
              />
            </>
          ) : (
            <p>Учень ще не здав цю роботу.</p>
          )}
          {work.assignments.description && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-label font-bold text-blue underline">
                Умова завдання
              </summary>
              <p className="wrap-anywhere whitespace-pre-line">
                {work.assignments.description}
              </p>
            </details>
          )}
        </section>
        <section aria-labelledby="review" className={card}>
          <h2
            id="review"
            ref={resultRef}
            tabIndex={-1}
            className="mb-4 text-h3 outline-none"
          >
            {justSaved
              ? work.status === 'reviewed'
                ? 'Оцінку збережено'
                : 'Роботу повернуто'
              : 'Оцінювання'}
          </h2>
          {work.status === 'submitted' && last ? (
            <ReviewForm
              workId={work.id}
              attemptId={last.id}
              onSaved={saved}
              onOutdated={() => {
                void reload()
                void getReviewWork(id).then((fresh) => {
                  if (!fresh) return
                  setWork(fresh)
                  setChosen(undefined)
                })
              }}
            />
          ) : (
            <>
              {work.status === 'reviewed' && (
                <p className="font-heading text-h2">{last?.score} зі 100</p>
              )}
              {work.status === 'returned' && (
                <p>Повернуто на доопрацювання. Чекаємо на нову спробу.</p>
              )}
              {work.status === 'assigned' && (
                <p>Оцінити можна буде після здачі.</p>
              )}
              {last?.teacher_comment && (
                <p className="mt-3 wrap-anywhere whitespace-pre-line">
                  <span className="block text-label font-bold">Коментар</span>
                  {last.teacher_comment}
                </p>
              )}
              {next ? (
                <div className="mt-5 border-t-2 border-line pt-4">
                  <p className="mb-3 text-label wrap-anywhere">
                    Далі: {studentName(next)}, «{next.assignments.title}»
                  </p>
                  <Link
                    to={`/teacher/homework/${next.id}`}
                    className="inline-flex min-h-12 items-center rounded-10 bg-blue px-4.5 py-2.5 text-label font-bold text-white hover:brightness-95"
                  >
                    Наступна робота
                  </Link>
                </div>
              ) : (
                justSaved && (
                  <p className="mt-5 border-t-2 border-line pt-4">
                    Усі надіслані роботи перевірено.
                  </p>
                )
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
