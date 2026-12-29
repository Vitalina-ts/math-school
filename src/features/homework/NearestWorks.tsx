import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { getMyWorks, type WorkRow } from './studentHomework'
import { WorkCard } from './WorkCard'
import { worksToDo } from './workStatus'

/** Три найближчі завдання на головній учня. */
export function NearestWorks() {
  // undefined — завантажується, null — не вдалося.
  const [works, setWorks] = useState<WorkRow[] | null>()

  useEffect(() => {
    let active = true
    void getMyWorks().then((rows) => {
      if (active) setWorks(rows)
    })
    return () => {
      active = false
    }
  }, [])

  const nearest = works && worksToDo(works).slice(0, 3)
  return (
    <section aria-labelledby="nearest-works" className="mt-8 max-w-2xl">
      <h2 id="nearest-works" className="mb-4 font-heading text-h3">
        Треба зробити
      </h2>
      {works === undefined && <p role="status">Завантажуємо завдання…</p>}
      {works === null && (
        <div role="alert" className="grid justify-items-start gap-3">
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
      {nearest?.length === 0 && (
        <p className="text-dim">Нових домашніх завдань немає.</p>
      )}
      {nearest && nearest.length > 0 && (
        <ul className="grid gap-3">
          {nearest.map((work) => (
            <WorkCard key={work.id} work={work} />
          ))}
        </ul>
      )}
      {works && (
        <Link
          to="homework"
          className="mt-2 inline-flex min-h-11 items-center text-label font-bold text-blue underline"
        >
          Усі домашні завдання
        </Link>
      )}
    </section>
  )
}
