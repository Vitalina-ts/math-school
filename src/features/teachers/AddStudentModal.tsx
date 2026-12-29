import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { connectionError, type Teacher } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { readFilters, studentStates } from '../students/filters'
import {
  fetchStudent,
  fetchStudents,
  studentState,
  type Student,
  type StudentPage,
} from '../students/students'
import { LessonsWarning } from './LessonsWarning'
import { moveStudent } from './teachers'

type Props = {
  teacher: Teacher
  teachers: Teacher[]
  /** Учні, які вже за цим викладачем. */
  ownIds: string[]
  onClose: () => void
  /** Список учнів змінився або виявився застарілим. */
  onChanged: () => void
}

const outdated = 'Дані учня щойно змінилися. Перевірте їх і спробуйте ще раз.'

/** Показуйте лише відкритим: кожне відкриття починається з чистого пошуку. */
export function AddStudentModal({
  teacher,
  teachers,
  ownIds,
  onClose,
  onChanged,
}: Props) {
  const showToast = useToast()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{
    key: string
    result: StudentPage | null
  }>()
  // Учень іншого викладача: перехід треба підтвердити.
  const [asking, setAsking] = useState<Student | null>(null)
  const [busyId, setBusyId] = useState<string>()
  const [error, setError] = useState<string>()
  const key = `${attempt} ${query}`

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => {
    let current = true
    const filters = readFilters(new URLSearchParams({ format: 'individual' }))
    void fetchStudents({ ...filters, q: query }).then((result) => {
      if (current) setLoaded({ key, result })
    })
    return () => {
      current = false
    }
  }, [key, query])

  function refresh() {
    setAttempt((value) => value + 1)
    onChanged()
  }

  async function add(student: Student) {
    setBusyId(student.id)
    const result = await moveStudent(student.id, student.teacher_id, teacher.id)
    setBusyId(undefined)
    if (result === 'saved') {
      showToast(`${student.first_name} ${student.last_name}: додано`)
      onChanged()
      onClose()
      return
    }
    setAsking(null)
    if (result === 'changed') {
      setError(outdated)
      refresh()
    } else setError(`Не вдалося додати учня. ${connectionError}`)
  }

  async function choose(id: string) {
    if (busyId) return
    setBusyId(id)
    setError(undefined)
    const fresh = await fetchStudent(id)
    setBusyId(undefined)
    if (!fresh) {
      setError(`Не вдалося перевірити дані учня. ${connectionError}`)
    } else if (fresh.format === 'group' || fresh.teacher_id === teacher.id) {
      setError(outdated)
      refresh()
    } else if (fresh.teacher_id) setAsking(fresh)
    else await add(fresh)
  }

  const loading = loaded?.key !== key
  const result = loaded?.result
  const previous = teachers.find(({ id }) => id === asking?.teacher_id)

  return (
    <Modal
      open
      onClose={onClose}
      title={asking ? 'Змінити викладача?' : 'Додати учня'}
      actions={
        asking && (
          <>
            <Button
              loading={busyId !== undefined}
              onClick={() => void add(asking)}
            >
              Змінити викладача
            </Button>
            <Button variant="outline" onClick={() => setAsking(null)}>
              Назад
            </Button>
          </>
        )
      }
    >
      {asking ? (
        <div className="space-y-3 wrap-anywhere" role="status">
          <p>
            <strong>
              {asking.first_name} {asking.last_name}
            </strong>{' '}
            зараз навчається в іншого викладача
            {previous && `: ${previous.first_name} ${previous.last_name}`}.
          </p>
          <p>
            Новий викладач — {teacher.first_name} {teacher.last_name}.
            Попередній одразу перестане бачити учня. Старі уроки й роботи
            лишаться.
          </p>
          <LessonsWarning count={asking.planned_lesson_count} />
        </div>
      ) : (
        <div className="space-y-4">
          <TextField
            label="Пошук серед індивідуальних учнів"
            type="search"
            autoComplete="off"
            maxLength={100}
            placeholder="Імʼя або прізвище"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <FormMessage error={error} />
          <div aria-busy={loading} className="min-h-40 text-label">
            {!result && loading && <p role="status">Завантаження…</p>}
            {!loading && result === null && (
              <div role="alert" className="space-y-3">
                <p>Не вдалося завантажити учнів. Перевірте інтернет.</p>
                <Button
                  variant="outline"
                  onClick={() => setAttempt(attempt + 1)}
                >
                  Спробувати ще раз
                </Button>
              </div>
            )}
            {!loading && result?.total === 0 && (
              <p role="status">
                {query
                  ? 'Нікого не знайдено. Учнів груп тут немає: їх додають у розділі «Групи».'
                  : 'Індивідуальних учнів ще немає.'}
              </p>
            )}
            {result && result.total > 0 && (
              <ul className={loading ? 'opacity-60' : ''}>
                {result.rows.map((student) => {
                  const name = `${student.first_name} ${student.last_name}`
                  const own = ownIds.includes(student.id)
                  const state = studentState(student)
                  return (
                    <li
                      key={student.id}
                      className="flex items-center justify-between gap-3 border-t-2 border-line py-2.5"
                    >
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-bold">{name}</p>
                        <p>
                          {student.grade} клас,{' '}
                          {own
                            ? 'уже в цього викладача'
                            : student.teacher_name
                              ? `викладач: ${student.teacher_name}`
                              : 'без викладача'}
                          {state !== 'active' &&
                            `, ${studentStates[state].toLowerCase()}`}
                        </p>
                      </div>
                      {!own && (
                        <Button
                          variant="outline"
                          aria-label={`Додати: ${name}`}
                          loading={busyId === student.id}
                          onClick={() => void choose(student.id)}
                        >
                          Додати
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {result && result.total > result.rows.length && (
              <p className="border-t-2 border-line pt-3">
                Показано перших {result.rows.length} із {result.total}. Уточніть
                пошук.
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
