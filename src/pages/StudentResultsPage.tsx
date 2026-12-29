import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/ui/Button'
import { AverageValue } from '../features/homework/AverageScore'
import { byReviewDate, lastAttempt } from '../features/homework/score'
import {
  getMyResults,
  type ResultRow,
} from '../features/homework/studentHomework'
import { formatDateTime } from '../lib/dates'

const shown = 10

export function StudentResultsPage() {
  // undefined — завантажується, null — не вдалося.
  const [works, setWorks] = useState<ResultRow[] | null>()

  useEffect(() => {
    let active = true
    void getMyResults().then((rows) => {
      if (active) setWorks(rows)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <h1 className="mb-5 font-heading text-h2">Результати</h1>
      {works === undefined && <p role="status">Завантажуємо результати…</p>}
      {works === null && (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>Не вдалося завантажити результати. Перевір інтернет.</p>
          <Button
            onClick={() => {
              setWorks(undefined)
              void getMyResults().then(setWorks)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {works && (
        <section className="max-w-2xl rounded-14 border-2 border-line bg-white p-5">
          <h2 className="text-label font-medium">Середня оцінка</h2>
          <AverageValue works={works} />
          {works.length > 0 && (
            <p className="mt-1 text-label text-dim">
              Перевірених робіт: {works.length}
            </p>
          )}
        </section>
      )}
      {works && works.length > 0 && (
        <section className="mt-7">
          <h2 className="mb-3 text-h3">Останні роботи</h2>
          <ul className="grid gap-3">
            {byReviewDate(works)
              .slice(0, shown)
              .map((work) => {
                const last = lastAttempt(work.submission_attempts)
                return (
                  <li
                    key={work.id}
                    className="rounded-14 border-2 border-line bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <Link
                          to={`/student/homework/${work.id}`}
                          className="inline-flex min-h-11 items-center text-lead font-bold wrap-anywhere text-blue underline"
                        >
                          {work.assignments.title}
                        </Link>
                        {last?.reviewed_at && (
                          <p className="text-small text-dim">
                            Перевірено: {formatDateTime(last.reviewed_at)}
                          </p>
                        )}
                      </div>
                      <p className="font-heading text-h3">
                        {last?.score} зі 100
                      </p>
                    </div>
                    {last?.teacher_comment && (
                      <p className="mt-3 border-t-2 border-line pt-3 wrap-anywhere whitespace-pre-line">
                        <span className="block text-label text-dim">
                          Коментар викладача
                        </span>
                        {last.teacher_comment}
                      </p>
                    )}
                  </li>
                )
              })}
          </ul>
          {works.length > shown && (
            <Link
              to="/student/homework"
              className="mt-3 inline-flex min-h-11 items-center text-label font-bold text-blue underline"
            >
              Усі перевірені роботи
            </Link>
          )}
        </section>
      )}
    </>
  )
}
