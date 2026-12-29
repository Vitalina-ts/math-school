import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Select, TextField } from '../components/ui/Field'
import { Table, type Column } from '../components/ui/Table'
import { fetchTeachers, type Teacher } from '../features/accounts/accounts'
import { plural } from '../features/accounts/accountText'
import { InviteModal } from '../features/accounts/InviteModal'
import { formatNames } from '../features/admin-leads/leadText'
import {
  changeFilters,
  readFilters,
  studentStates,
  type StudentFilters,
} from '../features/students/filters'
import {
  fetchStudents,
  stateTones,
  studentState,
  type StudentPage,
  type StudentRow,
} from '../features/students/students'

const pageSize = 20

const columns = (search: string): Column<StudentRow>[] => [
  {
    id: 'name',
    label: 'Учень',
    cell: (student) => (
      <Link
        to={`/admin/students/${student.id}`}
        state={{ search }}
        className="inline-flex min-h-11 items-center text-blue underline underline-offset-4"
      >
        {student.first_name} {student.last_name}
      </Link>
    ),
  },
  { id: 'grade', label: 'Клас', cell: (student) => student.grade },
  {
    id: 'format',
    label: 'Формат',
    cell: (student) => formatNames[student.format],
  },
  {
    id: 'teacher',
    label: 'Викладач або група',
    cell: (student) =>
      student.format === 'individual' ? (
        (student.teacher_name ?? 'Без викладача')
      ) : student.group_name ? (
        <>
          Група «{student.group_name}»
          {student.teacher_name && (
            <span className="block text-dim">{student.teacher_name}</span>
          )}
        </>
      ) : (
        'Ще без групи'
      ),
  },
  {
    id: 'status',
    label: 'Статус',
    cell: (student) => {
      const state = studentState(student)
      return <Badge tone={stateTones[state]}>{studentStates[state]}</Badge>
    },
  },
]

export function AdminStudentsPage() {
  const [params, setParams] = useSearchParams()
  const { search } = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const filters = readFilters(params)
  const { q, teacher, format, status, page } = filters
  const filtered = Boolean(q || teacher || format || status)

  const [teachers, setTeachers] = useState<Teacher[] | null>()
  const [loaded, setLoaded] = useState<{
    key: string
    result: StudentPage | null
  }>()
  const [attempt, setAttempt] = useState(0)
  const [inviting, setInviting] = useState(false)
  const key = JSON.stringify([q, teacher, format, status, page, attempt])

  // Текст пошуку потрапляє в адресу, коли людина перестала друкувати.
  // sentText — останнє, що надіслало це поле: лише чужі зміни адреси
  // («Назад», скидання) замінюють надрукований текст.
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
      setParams(changeFilters(window.location.search, { q: next }), {
        replace: true,
      })
    }, 300)
    return () => clearTimeout(timer)
  }, [text, sentText, setParams])

  useEffect(() => {
    let current = true
    const [q, teacher, format, status, page] = JSON.parse(key)
    const filters: StudentFilters = { q, teacher, format, status, page }
    void fetchStudents(filters).then((result) => {
      if (current) setLoaded({ key, result })
    })
    return () => {
      current = false
    }
  }, [key])

  useEffect(() => {
    void fetchTeachers().then(setTeachers)
  }, [attempt])

  const loading = loaded?.key !== key
  const result = loaded?.result
  const change = (name: keyof StudentFilters, value: string) =>
    setParams(changeFilters(window.location.search, { [name]: value }))

  function openInvite() {
    setInviting(true)
    // Викладачів могли запросити або вимкнути, доки сторінка була відкрита.
    void fetchTeachers().then((fresh) => {
      if (fresh) setTeachers(fresh)
    })
  }

  function reset() {
    setText('')
    setSentText('')
    setParams({})
    heading.current?.focus()
  }

  function openPage(next: number) {
    change('page', next > 1 ? String(next) : '')
    // Нова сторінка починається згори, і про це дізнається зчитувач екрана.
    heading.current?.focus()
  }

  const first = result ? (result.page - 1) * pageSize + 1 : 0
  const last = result ? first + result.rows.length - 1 : 0

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={heading} tabIndex={-1} className="font-heading text-h2">
          Учні
        </h1>
        <Button onClick={openInvite}>Додати учня</Button>
      </div>
      <div
        role="search"
        className="mt-6 grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <TextField
          label="Пошук"
          type="search"
          autoComplete="off"
          maxLength={100}
          placeholder="Імʼя або прізвище"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Select
          label="Викладач"
          value={teacher}
          onChange={(event) => change('teacher', event.target.value)}
          error={
            teachers === null
              ? 'Не вдалося завантажити викладачів. Перевірте інтернет і оновіть сторінку.'
              : undefined
          }
        >
          <option value="">Усі</option>
          {teacher && !teachers?.some(({ id }) => id === teacher) && (
            <option value={teacher}>
              {teachers === undefined ? 'Завантаження…' : 'Вибраний викладач'}
            </option>
          )}
          {teachers?.map(({ id, first_name, last_name, is_active }) => (
            <option key={id} value={id}>
              {first_name} {last_name}
              {!is_active && ' (доступ вимкнено)'}
            </option>
          ))}
        </Select>
        <Select
          label="Формат"
          value={format}
          onChange={(event) => change('format', event.target.value)}
        >
          <option value="">Усі</option>
          {Object.entries(formatNames).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select
          label="Статус"
          value={status}
          onChange={(event) => change('status', event.target.value)}
        >
          <option value="">Усі</option>
          {Object.entries(studentStates).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <p role="status" className="mt-5 min-h-6 text-label">
        {loading
          ? 'Завантаження…'
          : result &&
            result.total > 0 &&
            `${filtered ? 'Знайдено' : 'Усього'}: ${plural(result.total, 'учень', 'учні', 'учнів')}`}
      </p>
      {!loading && result === null && (
        <div role="alert">
          <p className="mb-4">
            Не вдалося завантажити учнів. Перевірте інтернет.
          </p>
          <Button onClick={() => setAttempt(attempt + 1)}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      {!loading && result?.total === 0 && (
        <div role="status">
          {filtered ? (
            <>
              <p className="mb-4">
                Нікого не знайдено. Змініть пошук або фільтри.
              </p>
              <Button variant="outline" onClick={reset}>
                Скинути фільтри
              </Button>
            </>
          ) : (
            <p>
              Учнів ще немає. Додайте першого або створіть акаунт із заявки в
              розділі «Заявки».
            </p>
          )}
        </div>
      )}
      {result && result.total > 0 && (
        // Доки вантажиться нове, старий список лишається, щоб екран не стрибав.
        <div
          aria-busy={loading}
          className={`mt-3 ${loading ? 'opacity-60' : ''}`}
        >
          <Table
            label="Учні"
            columns={columns(search)}
            rows={result.rows}
            rowKey={({ id }) => id}
          />
          {result.total > pageSize && (
            <nav
              aria-label="Сторінки списку"
              className="mt-5 flex flex-wrap items-center justify-between gap-4"
            >
              <p className="text-label">
                {first}–{last} із {result.total}
              </p>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  disabled={result.page === 1}
                  onClick={() => openPage(result.page - 1)}
                >
                  Назад
                </Button>
                <Button
                  variant="outline"
                  disabled={last >= result.total}
                  onClick={() => openPage(result.page + 1)}
                >
                  Далі
                </Button>
              </div>
            </nav>
          )}
        </div>
      )}
      <InviteModal
        role="student"
        teachers={teachers === undefined ? [] : teachers}
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={() => setAttempt((value) => value + 1)}
      />
    </>
  )
}
