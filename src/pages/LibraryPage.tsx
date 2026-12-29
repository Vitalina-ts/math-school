import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { Table, type Column } from '../components/ui/Table'
import { useToast } from '../components/ui/Toast'
import { plural } from '../features/accounts/accountText'
import { FormMessage } from '../features/auth/FormMessage'
import {
  cleanAbandonedLibraryFiles,
  fetchLibrary,
  updateMaterial,
} from '../features/library/library'
import { MaterialButtons } from '../features/library/MaterialButtons'
import { MaterialForm } from '../features/library/MaterialForm'
import { MaterialSearch } from '../features/library/MaterialSearch'
import {
  changeMaterialFilters,
  findMaterials,
  gradesText,
  kindNames,
  levelNames,
  readMaterialFilters,
  topicsOf,
  type Material,
} from '../features/library/materials'
import { viewHomeworkFile } from '../lib/homeworkFiles'

const pageSize = 20

// wrap-normal: короткі слова й кнопки не ламаються по літерах у вузькій таблиці.
const details: Column<Material>[] = [
  {
    id: 'topic',
    label: 'Тема',
    cell: ({ topic }) => <span className="wrap-normal">{topic}</span>,
  },
  { id: 'grade', label: 'Клас', cell: gradesText },
  {
    id: 'kind',
    label: 'Тип',
    cell: ({ kind, level }) => (
      <span className="wrap-normal">
        {kindNames[kind]}
        <span className="block text-dim">{levelNames[level]}</span>
      </span>
    ),
  },
]

const teacherColumns: Column<Material>[] = [
  {
    id: 'title',
    label: 'Назва',
    cell: ({ title, source }) => (
      <>
        {title}
        <span className="block font-normal text-dim">{source}</span>
      </>
    ),
  },
  ...details,
  {
    id: 'file',
    label: 'Файл',
    cell: (material) => (
      <div className="wrap-normal">
        <MaterialButtons material={material} />
      </div>
    ),
  },
]

/** Бібліотека: адміністратор наповнює, викладач лише читає. */
export function LibraryPage({ isAdmin = false }: { isAdmin?: boolean }) {
  const [params, setParams] = useSearchParams()
  const { page, ...filters } = readMaterialFilters(params)
  const heading = useRef<HTMLHeadingElement>(null)
  // undefined — завантажується, null — не вдалося.
  const [materials, setMaterials] = useState<Material[] | null>()
  const [adding, setAdding] = useState(false)
  // round — нове вікно щоразу, коли його відкривають: у ньому свіжі значення.
  const [editing, setEditing] = useState<{
    material: Material
    round: number
  }>()
  const [editOpen, setEditOpen] = useState(false)
  const [removing, setRemoving] = useState<Material>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const toast = useToast()

  // Текст пошуку потрапляє в адресу, коли людина перестала друкувати.
  // sentText — останнє, що надіслало це поле: лише чужі зміни адреси
  // («Назад», скидання) замінюють надрукований текст.
  const { q } = filters
  const [text, setText] = useState(q)
  const [sentText, setSentText] = useState(q)
  const [seenQ, setSeenQ] = useState(q)
  if (q !== seenQ) {
    setSeenQ(q)
    if (q !== sentText) {
      setSentText(q)
      setText(q)
    }
  }
  useEffect(() => {
    const next = text.trim()
    if (next === sentText) return
    const timer = setTimeout(() => {
      setSentText(next)
      setParams(changeMaterialFilters(window.location.search, { q: next }), {
        replace: true,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [text, sentText, setParams])

  useEffect(() => {
    let current = true
    void fetchLibrary().then((rows) => {
      if (current) setMaterials(rows)
    })
    if (isAdmin) void cleanAbandonedLibraryFiles()
    return () => {
      current = false
    }
  }, [isAdmin])

  const reload = () => void fetchLibrary().then(setMaterials)
  const found = materials ? findMaterials(materials, filters) : []
  const filtered = Object.values(filters).some(Boolean)
  const pages = Math.max(1, Math.ceil(found.length / pageSize))
  const current = Math.min(page, pages)
  const start = (current - 1) * pageSize
  const rows = found.slice(start, start + pageSize)

  function openPage(next: number) {
    setParams(
      changeMaterialFilters(window.location.search, {
        page: next > 1 ? String(next) : '',
      }),
    )
    // Нова сторінка починається згори, і про це дізнається зчитувач екрана.
    heading.current?.focus()
  }

  async function remove() {
    if (!removing || busy) return
    setBusy(true)
    const failure = await updateMaterial(removing.id, {
      archived_at: new Date().toISOString(),
    })
    setBusy(false)
    if (failure) return setError(failure)
    setRemoving(undefined)
    toast('Матеріал прибрано з бібліотеки')
    heading.current?.focus()
    reload()
  }

  const adminColumns: Column<Material>[] = [
    {
      id: 'title',
      label: 'Назва',
      cell: ({ id, title, source }) => (
        <>
          <button
            type="button"
            aria-label={`Відкрити: ${title}`}
            onClick={() =>
              void viewHomeworkFile(id, 'library').catch((error: Error) =>
                toast(error.message),
              )
            }
            className="min-h-11 cursor-pointer text-left font-bold text-blue underline underline-offset-4"
          >
            {title}
          </button>
          <span className="block font-normal text-dim">{source}</span>
        </>
      ),
    },
    ...details,
    {
      id: 'actions',
      label: 'Дії',
      cell: (material) => (
        <div className="flex flex-wrap gap-2 wrap-normal">
          <Button
            variant="outline"
            aria-label={`Змінити: ${material.title}`}
            onClick={() => {
              setEditing({ material, round: (editing?.round ?? 0) + 1 })
              setEditOpen(true)
            }}
          >
            Змінити
          </Button>
          <Button
            variant="danger"
            aria-label={`Прибрати з бібліотеки: ${material.title}`}
            onClick={() => {
              setError(undefined)
              setRemoving(material)
            }}
          >
            Прибрати
          </Button>
        </div>
      ),
    },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={heading} tabIndex={-1} className="font-heading text-h2">
          Бібліотека
        </h1>
        {isAdmin && (
          <Button onClick={() => setAdding(true)}>Додати матеріал</Button>
        )}
      </div>
      {materials === undefined && (
        <p role="status" className="mt-6">
          Завантажуємо бібліотеку…
        </p>
      )}
      {materials === null && (
        <div role="alert" className="mt-6">
          <p className="mb-4">
            Не вдалося завантажити бібліотеку. Перевірте інтернет.
          </p>
          <Button
            onClick={() => {
              setMaterials(undefined)
              reload()
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {materials?.length === 0 && (
        <p role="status" className="mt-6">
          {isAdmin
            ? 'Матеріалів ще немає. Додайте перший, і викладачі побачать його у своїй бібліотеці.'
            : 'Матеріалів ще немає. Їх додає адміністратор.'}
        </p>
      )}
      {materials && materials.length > 0 && (
        <>
          <div className="mt-6">
            <MaterialSearch
              wide
              materials={materials}
              filters={{ ...filters, q: text }}
              onChange={(name, value) =>
                name === 'q'
                  ? setText(value)
                  : setParams(
                      changeMaterialFilters(window.location.search, {
                        [name]: value,
                      }),
                    )
              }
            />
          </div>
          <p role="status" className="mt-5 min-h-6 text-label">
            {found.length > 0
              ? `${filtered ? 'Знайдено' : 'Усього'}: ${plural(found.length, 'матеріал', 'матеріали', 'матеріалів')}`
              : 'Нічого не знайдено. Змініть пошук або фільтри.'}
          </p>
          {found.length === 0 && (
            <div className="mt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setText('')
                  setSentText('')
                  setParams({})
                  heading.current?.focus()
                }}
              >
                Скинути фільтри
              </Button>
            </div>
          )}
          {found.length > 0 && (
            <div className="mt-3">
              <Table
                label="Матеріали"
                columns={isAdmin ? adminColumns : teacherColumns}
                rows={rows}
                rowKey={({ id }) => id}
              />
            </div>
          )}
          {pages > 1 && (
            <nav
              aria-label="Сторінки списку"
              className="mt-5 flex flex-wrap items-center justify-between gap-4"
            >
              <p className="text-label">
                {start + 1}–{start + rows.length} із {found.length}
              </p>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  disabled={current === 1}
                  onClick={() => openPage(current - 1)}
                >
                  Назад
                </Button>
                <Button
                  variant="outline"
                  disabled={current === pages}
                  onClick={() => openPage(current + 1)}
                >
                  Далі
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
      {isAdmin && (
        <>
          <MaterialForm
            open={adding}
            topics={topicsOf(materials ?? [], true)}
            onClose={() => setAdding(false)}
            onSaved={reload}
          />
          {editing && (
            <MaterialForm
              key={editing.round}
              open={editOpen}
              material={editing.material}
              topics={topicsOf(materials ?? [], true)}
              onClose={() => setEditOpen(false)}
              onSaved={reload}
            />
          )}
          <Modal
            open={!!removing}
            title="Прибрати з бібліотеки?"
            onClose={() => {
              if (!busy) setRemoving(undefined)
            }}
            actions={
              <>
                <Button
                  variant="danger"
                  loading={busy}
                  onClick={() => void remove()}
                >
                  Прибрати
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setRemoving(undefined)}
                >
                  Скасувати
                </Button>
              </>
            }
          >
            <p className="font-bold wrap-anywhere">{removing?.title}</p>
            <p className="mt-2">
              Викладачі більше не зможуть додати цей матеріал. У вже заданих
              домашніх завданнях він лишиться.
            </p>
            <FormMessage error={error} />
          </Modal>
        </>
      )}
    </>
  )
}
