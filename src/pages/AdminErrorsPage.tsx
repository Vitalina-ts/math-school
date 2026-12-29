import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Table, type Column } from '../components/ui/Table'
import {
  getErrors,
  shownErrors,
  type LoggedError,
} from '../features/admin-errors/errorLog'
import { formatDateTime } from '../lib/dates'

const roles = {
  admin: 'Адмін',
  teacher: 'Викладач',
  student: 'Учень',
}

/** На вузькому екрані переносимо адресу перед «/», а не посеред слова. */
const PagePath = ({ path }: { path: string }) =>
  path.split(/(?=\/)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ))

const columns: Column<LoggedError>[] = [
  { id: 'message', label: 'Що сталося', cell: ({ message }) => message },
  {
    id: 'page',
    label: 'Сторінка',
    cell: ({ page }) => <PagePath path={page} />,
  },
  {
    id: 'role',
    label: 'У кого',
    cell: ({ role }) => (
      <span className="whitespace-nowrap">
        {role ? roles[role] : 'Без входу'}
      </span>
    ),
  },
  { id: 'count', label: 'Разів', cell: ({ count }) => count },
  {
    id: 'last',
    label: 'Востаннє',
    cell: ({ last_at }) => formatDateTime(last_at),
  },
  {
    id: 'version',
    label: 'Версія',
    cell: ({ version }) => <span className="whitespace-nowrap">{version}</span>,
  },
]

/** Журнал збоїв сайту. */
export function AdminErrorsPage() {
  const [errors, setErrors] = useState<LoggedError[] | null>(null)
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>('loading')
  // Відповідь на старіший запит не має замінити новішу.
  const version = useRef(0)

  const load = useCallback(async () => {
    const current = ++version.current
    const found = await getErrors()
    if (version.current !== current) return
    if (found) setErrors(found)
    setState(found ? 'ready' : 'failed')
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- стан змінює відповідь сервера
    void load()
  }, [load])

  function reload() {
    setState('loading')
    void load()
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-h2">Помилки</h1>
        {errors && (
          <Button
            variant="outline"
            loading={state === 'loading'}
            onClick={reload}
          >
            Оновити
          </Button>
        )}
      </div>
      <p className="mt-3 max-w-3xl">
        Збої, які сталися в людей на сайті. Однакові за день зібрано в один
        рядок. Імен і контактів тут немає. Записи зникають через 30 днів.
      </p>
      {state === 'failed' && (
        <div className="mt-6" role="alert">
          <p className="mb-4">
            Не вдалося завантажити журнал. Перевірте інтернет.
          </p>
          <Button onClick={reload}>Спробувати ще раз</Button>
        </div>
      )}
      {!errors && state === 'loading' && (
        <p className="mt-6" role="status">
          Завантаження…
        </p>
      )}
      {errors?.length === 0 && state !== 'failed' && (
        <p className="mt-6">Помилок немає.</p>
      )}
      {errors && errors.length > 0 && (
        <div className="mt-6">
          <Table
            label="Помилки сайту"
            columns={columns}
            rows={errors}
            rowKey={({ id }) => id}
          />
          {errors.length === shownErrors && (
            <p className="mt-4 text-label text-dim">
              Показано останні {shownErrors}.
            </p>
          )}
        </div>
      )}
    </>
  )
}
