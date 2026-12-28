import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { Button } from '../../components/ui/Button'
import { Select, TextArea, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import {
  checkDraft,
  isChanged,
  trialMinutes,
  type LessonDraft,
  type LessonErrors,
} from './lessonDraft'
import {
  fetchLastUrl,
  fetchOwnStudents,
  lessonStatuses,
  lessonTypes,
  saveLesson,
  type Lesson,
  type LessonChanges,
  type OwnStudent,
  type SaveResult,
} from './lessons'

/** Порядок полів на екрані: фокус переходить до першої помилки. */
const fieldOrder: (keyof LessonDraft)[] = [
  'type',
  'studentId',
  'date',
  'time',
  'minutes',
  'status',
  'url',
  'topic',
  'preparation',
  'note',
]

const problems: Partial<Record<SaveResult, LessonErrors>> = {
  teacher_busy: { time: 'У цей час уже є урок. Виберіть інший.' },
  student_busy: { time: 'У цей час уже є урок: учень зайнятий.' },
  trial: { type: 'Пробний урок у цього учня вже є.' },
  student: { studentId: 'Це не ваш учень. Виберіть іншого.' },
}

type Props = {
  initial: LessonDraft
  /** Урок, який змінюємо. Немає — створюємо новий. */
  lesson?: Lesson
  onClose: () => void
  onSaved: (date: string) => void
}

/** Показуйте лише відкритою: кожне відкриття починається з initial. */
export function LessonForm({ initial, lesson, onClose, onSaved }: Props) {
  const formId = useId()
  const showToast = useToast()
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState<LessonErrors>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)
  // undefined — ще завантажуються, null — не вдалося.
  const [students, setStudents] = useState<OwnStudent[] | null>()
  // Зміни, які чекають на підтвердження.
  const [asking, setAsking] = useState<LessonChanges | null>(null)
  const [leaving, setLeaving] = useState(false)
  // Надруковане людиною не замінюємо підказками.
  const touched = useRef({
    url: lesson !== undefined,
    minutes: lesson !== undefined,
  })
  const chosenStudent = useRef(initial.studentId)

  const dirty = isChanged(initial, draft)
  const blocker = useUnsavedChanges(dirty)

  const loadStudents = useCallback(
    () => fetchOwnStudents().then(setStudents),
    [],
  )
  useEffect(() => {
    void loadStudents()
  }, [loadStudents])

  const options = [...(students ?? [])]
  // Учень уроку міг стати неактивним або перейти в групу.
  if (lesson?.student_id && !options.some(({ id }) => id === lesson.student_id))
    options.unshift({ id: lesson.student_id, name: lesson.name })

  const change = (change: Partial<LessonDraft>) => {
    setDraft((current) => ({ ...current, ...change }))
    setErrors((current) => {
      const next = { ...current }
      for (const field of Object.keys(change)) {
        delete next[field as keyof LessonDraft]
      }
      return next
    })
  }
  const field = (name: keyof LessonDraft) => ({
    name,
    value: draft[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      change({ [name]: event.target.value }),
  })

  function changeType(type: LessonDraft['type']) {
    const minutes = type === 'trial' ? trialMinutes : ''
    change(touched.current.minutes ? { type } : { type, minutes })
  }

  function changeStudent(studentId: string) {
    chosenStudent.current = studentId
    if (touched.current.url) return change({ studentId })
    change({ studentId, url: '' })
    if (!studentId) return
    void fetchLastUrl(studentId).then((url) => {
      if (url && chosenStudent.current === studentId && !touched.current.url) {
        change({ url })
      }
    })
  }

  function showErrors(form: HTMLFormElement | null, found: LessonErrors) {
    setErrors(found)
    const first = fieldOrder.find((name) => found[name])
    const control = first && form?.elements.namedItem(first)
    if (control instanceof HTMLElement) control.focus()
  }

  async function save(changes: LessonChanges) {
    setAsking(null)
    setMessage(undefined)
    setSaving(true)
    const result = await saveLesson(lesson?.id, changes)
    setSaving(false)
    if (result === 'saved') {
      showToast(
        changes.status === 'cancelled' && lesson?.status !== 'cancelled'
          ? 'Урок скасовано'
          : lesson
            ? 'Зміни збережено'
            : 'Урок додано',
      )
      onSaved(draft.date)
      return
    }
    const found = problems[result]
    if (found) {
      showErrors(document.getElementById(formId) as HTMLFormElement, found)
    } else if (result === 'missing') {
      setMessage('Цей урок уже недоступний. Оновіть сторінку.')
    } else setMessage(`Не вдалося зберегти урок. ${connectionError}`)
  }

  const cancels = (changes: LessonChanges) =>
    changes.status === 'cancelled' && lesson?.status !== 'cancelled'
  const isPast = (startsAt?: string) =>
    startsAt !== undefined && Date.parse(startsAt) < Date.now()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setMessage(undefined)
    const { changes, errors: found } = checkDraft(draft)
    if (!changes) return showErrors(event.currentTarget, found)
    setErrors({})
    if (
      cancels(changes) ||
      isPast(lesson?.starts_at) ||
      isPast(changes.starts_at)
    ) {
      setAsking(changes)
    } else void save(changes)
  }

  const warnUnsaved = leaving || blocker.state === 'blocked'
  function close() {
    if (saving) return
    if (warnUnsaved) return stay()
    if (asking) return setAsking(null)
    if (dirty) setLeaving(true)
    else onClose()
  }
  function stay() {
    blocker.reset?.()
    setLeaving(false)
  }
  function leave() {
    if (blocker.state === 'blocked') blocker.proceed()
    else onClose()
  }

  if (warnUnsaved) {
    return (
      <Modal
        open
        onClose={close}
        title="Урок не збережено"
        actions={
          <>
            <Button autoFocus onClick={stay}>
              Повернутися до форми
            </Button>
            <Button variant="danger" onClick={leave}>
              Не зберігати
            </Button>
          </>
        }
      >
        <p>Якщо закрити форму зараз, введене зникне.</p>
      </Modal>
    )
  }

  if (asking) {
    const cancelling = cancels(asking)
    return (
      <Modal
        open
        onClose={close}
        title={
          cancelling
            ? 'Скасувати урок?'
            : lesson
              ? 'Змінити минулий урок?'
              : 'Додати урок у минулому?'
        }
        actions={
          <>
            <Button autoFocus variant="outline" onClick={() => setAsking(null)}>
              Повернутися до форми
            </Button>
            <Button
              variant={cancelling ? 'danger' : 'primary'}
              onClick={() => void save(asking)}
            >
              {cancelling
                ? 'Скасувати урок'
                : lesson
                  ? 'Зберегти зміни'
                  : 'Додати урок'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {cancelling && (
            <p>
              Урок лишиться в календарі як скасований, а час звільниться. Інші
              зміни у формі теж збережуться.
            </p>
          )}
          {isPast(lesson?.starts_at) ? (
            <p>Цей урок уже почався або минув.</p>
          ) : (
            isPast(asking.starts_at) && <p>Вибраний час уже минув.</p>
          )}
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      open
      onClose={close}
      title={lesson ? 'Змінити урок' : 'Новий урок'}
      actions={
        <>
          {/* key: інакше React перетворив би на неї кнопку «Повернутися до
              форми» просто під час натискання, і форма надіслалася б. */}
          <Button key="submit" type="submit" form={formId} loading={saving}>
            {lesson ? 'Зберегти' : 'Додати урок'}
          </Button>
          <Button variant="outline" onClick={close}>
            Закрити
          </Button>
        </>
      }
    >
      <form
        id={formId}
        method="post"
        noValidate
        autoComplete="off"
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <FormMessage error={message} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select
            label="Тип"
            {...field('type')}
            onChange={(event) =>
              changeType(event.target.value as LessonDraft['type'])
            }
          >
            <option value="individual">{lessonTypes.individual}</option>
            <option value="trial">{lessonTypes.trial}</option>
          </Select>
          <Select
            label="Учень"
            required
            hint={
              students?.length === 0
                ? 'У вас поки немає активних індивідуальних учнів'
                : undefined
            }
            {...field('studentId')}
            onChange={(event) => changeStudent(event.target.value)}
          >
            <option value="">
              {students === undefined ? 'Завантаження…' : 'Виберіть учня'}
            </option>
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </div>
        {students === null && (
          <div role="alert" className="space-y-3 text-label">
            <p>Не вдалося завантажити учнів. Перевірте інтернет.</p>
            <Button
              variant="outline"
              onClick={() => {
                setStudents(undefined)
                void loadStudents()
              }}
            >
              Спробувати ще раз
            </Button>
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Дата" type="date" required {...field('date')} />
          <TextField
            label="Початок (за Києвом)"
            type="time"
            required
            {...field('time')}
          />
          <TextField
            label="Тривалість, хвилин"
            type="number"
            inputMode="numeric"
            min={5}
            max={480}
            required
            {...field('minutes')}
            onChange={(event) => {
              touched.current.minutes = true
              change({ minutes: event.target.value })
            }}
          />
          {lesson && (
            <Select label="Статус" {...field('status')}>
              {Object.entries(lessonStatuses).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </div>
        <TextField
          label="Посилання на урок"
          type="url"
          placeholder="https://"
          {...field('url')}
          onChange={(event) => {
            touched.current.url = true
            change({ url: event.target.value })
          }}
        />
        <TextField label="Тема" {...field('topic')} />
        <TextArea
          label="Що підготувати"
          hint="Це побачить учень"
          {...field('preparation')}
        />
        <TextArea
          label="Приватна нотатка"
          hint="Учень її не побачить"
          {...field('note')}
        />
      </form>
    </Modal>
  )
}
