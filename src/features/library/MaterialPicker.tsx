import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { viewHomeworkFile } from '../../lib/homeworkFiles'
import { fetchLibrary } from './library'
import { MaterialSearch } from './MaterialSearch'
import {
  findMaterials,
  gradesText,
  kindNames,
  levelNames,
  noFilters,
  type Material,
} from './materials'

const shown = 20

type Props = {
  open: boolean
  chosen: string[]
  onClose: () => void
  onChange: (material: Material, checked: boolean) => void
}

/** Вікно «Додати з бібліотеки» у формі домашнього завдання. */
export function MaterialPicker({ open, chosen, onClose, onChange }: Props) {
  // undefined — завантажується, null — не вдалося.
  const [materials, setMaterials] = useState<Material[] | null>()
  const [attempt, setAttempt] = useState(0)
  const [filters, setFilters] = useState(noFilters)
  const toast = useToast()

  // Щоразу, коли вікно відкривають: бібліотеку могли змінити.
  useEffect(() => {
    if (!open) return
    let current = true
    void fetchLibrary().then((rows) => {
      if (current) setMaterials(rows)
    })
    return () => {
      current = false
    }
  }, [open, attempt])

  const found = materials ? findMaterials(materials, filters) : []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Додати з бібліотеки"
      actions={<Button onClick={onClose}>Готово</Button>}
    >
      {materials === undefined && <p role="status">Завантажуємо бібліотеку…</p>}
      {materials === null && (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>Не вдалося завантажити бібліотеку. Перевірте інтернет.</p>
          <Button
            variant="outline"
            onClick={() => {
              setMaterials(undefined)
              setAttempt(attempt + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {materials?.length === 0 && (
        <p>Бібліотека ще порожня. Матеріали додає адміністратор.</p>
      )}
      {materials && materials.length > 0 && (
        <>
          <MaterialSearch
            materials={materials}
            filters={filters}
            onChange={(name, value) =>
              setFilters((old) => ({ ...old, [name]: value }))
            }
          />
          <p role="status" className="mt-4 text-label">
            {found.length === 0
              ? 'Нічого не знайдено. Змініть пошук або фільтри.'
              : found.length > shown
                ? `Показано ${shown} із ${found.length}. Уточніть пошук.`
                : `Знайдено: ${found.length}`}
          </p>
          <ul className="mt-2 divide-y-2 divide-line">
            {found.slice(0, shown).map((material) => (
              <li
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
              >
                <div className="min-w-0 flex-1 basis-56 wrap-anywhere">
                  <Checkbox
                    label={material.title}
                    checked={chosen.includes(material.id)}
                    onChange={(event) =>
                      onChange(material, event.target.checked)
                    }
                    hint={`${material.topic} · клас ${gradesText(material)} · ${kindNames[material.kind].toLowerCase()} · ${levelNames[material.level].toLowerCase()}`}
                  />
                </div>
                <Button
                  variant="outline"
                  aria-label={`Переглянути: ${material.title}`}
                  onClick={() =>
                    void viewHomeworkFile(material.id, 'library').catch(
                      (error: Error) => toast(error.message),
                    )
                  }
                >
                  Переглянути
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}
