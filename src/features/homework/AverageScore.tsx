import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { averageScore, formatScore } from './score'
import { getMyResults, type ResultRow } from './studentHomework'

/** Середня оцінка на головній учня. */
export function AverageScore() {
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
    <section
      aria-labelledby="average-score"
      className="mt-6 max-w-2xl rounded-14 border-2 border-line bg-white p-5"
    >
      <h2 id="average-score" className="text-label font-medium">
        Середня оцінка
      </h2>
      {works === undefined && <p role="status">Завантаження…</p>}
      {works === null && (
        <div role="alert" className="mt-2 grid justify-items-start gap-3">
          <p>Не вдалося завантажити оцінки. Перевір інтернет.</p>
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
        <>
          <AverageValue works={works} />
          <Link
            to="/student/results"
            className="mt-1 inline-flex min-h-11 items-center text-label font-bold text-blue underline"
          >
            Усі результати
          </Link>
        </>
      )}
    </section>
  )
}

export function AverageValue({ works }: { works: ResultRow[] }) {
  const average = averageScore(works)
  return average === null ? (
    <p className="mt-1">
      Оцінок ще немає. Вони зʼявляться, коли викладач перевірить першу роботу.
    </p>
  ) : (
    <p className="mt-1 font-heading text-h2">{formatScore(average)} зі 100</p>
  )
}
