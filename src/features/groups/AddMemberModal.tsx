import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { formatPeriod } from '../../lib/dates'
import { connectionError } from '../accounts/accounts'
import { plural } from '../accounts/accountText'
import { FormMessage } from '../auth/FormMessage'
import { readFilters } from '../students/filters'
import {
  fetchStudent,
  fetchStudents,
  type StudentPage,
  type StudentRow,
} from '../students/students'
import {
  addMember,
  type AddResult,
  type Group,
  type Member,
  type OverlapLesson,
} from './groups'

const problems: Record<Exclude<AddResult, 'added' | 'overlap'>, string> = {
  missing: 'Учня або групу не знайдено. Оновіть сторінку.',
  closed: 'Групу закрито. Відкрийте її знову, щоб додати учня.',
  inactive: 'Учень на паузі або його доступ вимкнено.',
  member: 'Учень уже в цій групі.',
  busy: 'Учень уже в іншій групі. Спершу заберіть його звідти.',
  format: 'Учень навчається індивідуально. Спершу змініть формат.',
  failed: `Не вдалося додати учня. ${connectionError}`,
}

type Props = {
  group: Group
  members: Member[]
  onClose: () => void
  /** Склад змінився або виявився застарілим. */
  onChanged: () => void
}

type Asking = { student: StudentRow; lessons: number }
type Overlap = { name: string; lessons: OverlapLesson[] }

/** Отримує фокус, щоб список помітили й почули. */
function OverlapMessage({ name, lessons }: Overlap) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [lessons])
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="space-y-2 rounded-14 border-2 border-redt p-4 text-label"
    >
      <p className="font-bold wrap-anywhere text-redt">
        Не вдалося додати учня до групи. {name}: уже є заплановані уроки в цей
        час (за Києвом):
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {lessons.map(({ starts_at, ends_at }) => (
          <li key={starts_at}>{formatPeriod(starts_at, ends_at)}</li>
        ))}
      </ul>
      <p>Спочатку усуньте накладання в розкладі.</p>
    </div>
  )
}

/** Показуйте лише відкритим: кожне відкриття починається з чистого пошуку. */
export function AddMemberModal({ group, members, onClose, onChanged }: Props) {
  const showToast = useToast()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{
    key: string
    result: StudentPage | null
  }>()
  // Учень, якому пропонуємо змінити формат.
  const [asking, setAsking] = useState<Asking | null>(null)
  const [busyId, setBusyId] = useState<string>()
  const [error, setError] = useState<string>()
  const [overlap, setOverlap] = useState<Overlap | null>(null)
  const key = `${attempt} ${query}`

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => {
    let current = true
    const filters = readFilters(new URLSearchParams({ status: 'active' }))
    void fetchStudents({ ...filters, q: query }).then((result) => {
      if (current) setLoaded({ key, result })
    })
    return () => {
      current = false
    }
  }, [key, query])

  async function add(student: StudentRow, changeFormat: boolean) {
    if (busyId) return
    setBusyId(student.id)
    setError(undefined)
    setOverlap(null)
    const { result, lessons = [] } = await addMember(
      group.id,
      student.id,
      changeFormat,
    )
    setBusyId(undefined)
    if (result === 'added') {
      showToast(`${student.first_name} ${student.last_name}: додано до групи`)
      onChanged()
      onClose()
      return
    }
    setAsking(null)
    if (result === 'overlap') {
      setOverlap({
        name: `${student.first_name} ${student.last_name}`,
        lessons,
      })
      return
    }
    setError(problems[result])
    if (result !== 'failed') {
      // Дані змінилися, доки вікно було відкрите.
      setAttempt((value) => value + 1)
      onChanged()
    }
  }

  async function choose(student: StudentRow) {
    if (busyId) return
    if (student.format === 'group') return add(student, false)
    setBusyId(student.id)
    setError(undefined)
    setOverlap(null)
    const fresh = await fetchStudent(student.id)
    setBusyId(undefined)
    if (!fresh) setError(`Не вдалося перевірити уроки учня. ${connectionError}`)
    else setAsking({ student, lessons: fresh.planned_lesson_count })
  }

  const memberIds = new Set(members.map(({ id }) => id))
  const loading = loaded?.key !== key
  const result = loaded?.result

  return (
    <Modal
      open
      onClose={onClose}
      title={asking ? 'Змінити формат?' : 'Додати учня'}
      actions={
        asking && (
          <>
            <Button
              loading={busyId !== undefined}
              onClick={() => void add(asking.student, true)}
            >
              Змінити формат і додати
            </Button>
            <Button variant="outline" onClick={() => setAsking(null)}>
              Назад
            </Button>
          </>
        )
      }
    >
      {asking ? (
        <div className="space-y-3" role="status">
          <p>
            <strong className="wrap-anywhere">
              {asking.student.first_name} {asking.student.last_name}
            </strong>{' '}
            навчається індивідуально. Щоб додати до групи «{group.name}», формат
            треба змінити на груповий.
          </p>
          <p>
            Учня вестиме викладач групи: {group.teacher_name}.
            {asking.student.teacher_name &&
              asking.student.teacher_name !== group.teacher_name &&
              ` ${asking.student.teacher_name} одразу перестане бачити учня.`}
          </p>
          {asking.lessons > 0 && (
            <p className="font-bold">
              В учня ще{' '}
              {plural(
                asking.lessons,
                'майбутній індивідуальний урок',
                'майбутні індивідуальні уроки',
                'майбутніх індивідуальних уроків',
              )}
              . Самі вони не зникнуть: змініть або скасуйте їх у календарі.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <TextField
            label="Пошук серед активних учнів"
            type="search"
            autoComplete="off"
            maxLength={100}
            placeholder="Імʼя або прізвище"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <FormMessage error={error} />
          {overlap && <OverlapMessage {...overlap} />}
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
                  ? 'Нікого не знайдено. Учнів на паузі тут немає.'
                  : 'Активних учнів ще немає.'}
              </p>
            )}
            {result && result.total > 0 && (
              <ul className={loading ? 'opacity-60' : ''}>
                {result.rows.map((student) => {
                  const name = `${student.first_name} ${student.last_name}`
                  const isMember = memberIds.has(student.id)
                  const taken = isMember || student.group_name !== null
                  return (
                    <li
                      key={student.id}
                      className="flex items-center justify-between gap-3 border-t-2 border-line py-2.5"
                    >
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-bold">{name}</p>
                        <p>
                          {student.grade} клас,{' '}
                          {isMember
                            ? 'уже в цій групі'
                            : student.group_name
                              ? `у групі «${student.group_name}»`
                              : student.format === 'individual'
                                ? 'індивідуально'
                                : 'ще без групи'}
                        </p>
                      </div>
                      {!taken && (
                        <Button
                          variant="outline"
                          aria-label={`Додати: ${name}`}
                          loading={busyId === student.id}
                          onClick={() => void choose(student)}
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
