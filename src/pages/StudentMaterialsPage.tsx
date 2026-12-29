import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/ui/Button'
import { fetchMyMaterials } from '../features/library/library'
import { MaterialButtons } from '../features/library/MaterialButtons'
import { kindNames, type AssignedMaterial } from '../features/library/materials'

/** Матеріали з домашніх завдань учня. Решти бібліотеки база не віддає. */
export function StudentMaterialsPage() {
  // undefined — завантажується, null — не вдалося.
  const [materials, setMaterials] = useState<AssignedMaterial[] | null>()

  useEffect(() => {
    let active = true
    void fetchMyMaterials().then((rows) => {
      if (active) setMaterials(rows)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <h1 className="font-heading text-h2">Матеріали</h1>
      {materials === undefined && (
        <p role="status" className="mt-5">
          Завантажуємо матеріали…
        </p>
      )}
      {materials === null && (
        <div role="alert" className="mt-5 grid justify-items-start gap-3">
          <p>Не вдалося завантажити матеріали. Перевір інтернет.</p>
          <Button
            onClick={() => {
              setMaterials(undefined)
              void fetchMyMaterials().then(setMaterials)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {materials?.length === 0 && (
        <p className="mt-5 text-dim">
          Матеріалів ще немає. Коли викладач додасть їх до домашнього завдання,
          вони зʼявляться тут.
        </p>
      )}
      {materials && materials.length > 0 && (
        <ul className="mt-5 grid gap-3">
          {materials.map((material) => (
            <li
              key={material.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-14 border-2 border-line bg-white p-4"
            >
              <div className="min-w-0 wrap-anywhere">
                <h2 className="text-lead font-bold">{material.title}</h2>
                <p className="text-label text-dim">
                  {material.topic} · {kindNames[material.kind].toLowerCase()} ·{' '}
                  {material.source}
                </p>
                <ul aria-label="Завдання з цим матеріалом">
                  {material.works.map((work) => (
                    <li key={work.id}>
                      <Link
                        to={`/student/homework/${work.id}`}
                        className="inline-flex min-h-11 items-center text-label text-blue underline underline-offset-4"
                      >
                        Завдання: {work.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <MaterialButtons material={material} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
