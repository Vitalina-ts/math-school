import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import {
  Checkbox,
  Select,
  TextArea,
  TextField,
} from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { addKyivWeeks, formatStart, fromKyivFields } from '../../lib/dates'
import { plural } from '../accounts/accountText'
import { connectionError, type Teacher } from '../accounts/accounts'
import { fetchSchedule } from '../hours/hours'
import { OffDates } from '../hours/OffDates'
import { movedLessons, offLessons, type OffLesson } from '../hours/workingHours'
import { FormMessage } from '../auth/FormMessage'
import { BusyDates } from './BusyDates'
import {
  affectsSeries,
  checkDraft,
  isChanged,
  membersBusy,
  trialMinutes,
  type LessonDraft,
  type LessonErrors,
} from './lessonDraft'
import {
  createSeries,
  fetchFollowing,
  fetchLastUrl,
  fetchOwnGroups,
  fetchOwnStudents,
  lessonStatuses,
  lessonTypes,
  saveLesson,
  updateSeries,
  type BusyDate,
  type Lesson,
  type LessonChanges,
  type OwnGroup,
  type OwnStudent,
  type SaveResult,
  type SeriesResult,
} from './lessons'

/** Порядок полів на екрані: фокус переходить до першої помилки. */
const fieldOrder: (keyof LessonDraft)[] = [
  'teacherId',
  'type',
  'studentId',
  'groupId',
  'date',
  'time',
  'minutes',
  'status',
  'url',
  'topic',
  'preparation',
  'note',
]

const problems: Partial<
  Record<SaveResult | SeriesResult['result'], LessonErrors>
> = {
  teacher_busy: { time: 'У цей час уже є урок. Виберіть інший.' },
  student_busy: { time: 'У цей час уже є урок: учень зайнятий.' },
  group_busy: { time: 'У цей час у групи вже є урок. Виберіть інший.' },
  group: { groupId: 'Ця група не ваша або вже закрита. Виберіть іншу.' },
  trial: { type: 'Пробний урок у цього учня вже є.' },
  student: { studentId: 'Це не ваш учень. Виберіть іншого.' },
}

/** Адміністратор ставить урок не собі, тому й помилки інші. */
const adminProblems: typeof problems = {
  ...problems,
  teacher_busy: { time: 'У викладача в цей час уже є урок. Виберіть інший.' },
  student: { teacherId: 'Цей викладач зараз не веде цього учня.' },
  group: { teacherId: 'Цей викладач зараз не веде цю групу або її закрито.' },
}

type SaveAnswer = {
  result: SaveResult | SeriesResult['result']
  busy?: BusyDate[]
  students?: string[]
}

type Props = {
  initial: LessonDraft
  /** Урок, який змінюємо. Немає — створюємо новий. */
  lesson?: Lesson
  /** Є — форма адміністратора: викладача вибирають. */
  teachers?: Teacher[]
  onClose: () => void
  onSaved: (date: string) => void
}

/** Показуйте лише відкритою: кожне відкриття починається з initial. */
export function LessonForm({
  initial,
  lesson,
  teachers,
  onClose,
  onSaved,
}: Props) {
  const forAdmin = teachers !== undefined
  const formId = useId()
  const showToast = useToast()
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState<LessonErrors>({})
  const [message, setMessage] = useState<string>()
  // Дати, через які серію не збережено.
  const [busy, setBusy] = useState<BusyDate[]>([])
  const [saving, setSaving] = useState(false)
  // undefined — ще завантажуються, null — не вдалося.
  const [students, setStudents] = useState<OwnStudent[] | null>()
  const [groups, setGroups] = useState<OwnGroup[] | null>()
  // Зміни, які чекають на підтвердження.
  const [asking, setAsking] = useState<LessonChanges | null>(null)
  // Уроки поза робочими годинами: про них попереджаємо перед збереженням.
  const [offDates, setOffDates] = useState<OffLesson[]>([])
  const [leaving, setLeaving] = useState(false)
  // Надруковане людиною не замінюємо підказками.
  const touched = useRef({
    url: lesson !== undefined,
    minutes: lesson !== undefined,
  })
  const chosenStudent = useRef(initial.studentId)

  const dirty = isChanged(initial, draft)
  const blocker = useUnsavedChanges(dirty)

  // Чиї учні й групи у списках. Порожньо — викладача ще не вибрано.
  const owner = forAdmin ? draft.teacherId : undefined
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (owner === '') return
    // Відповідь про попереднього викладача вже не потрібна.
    let current = true
    void fetchOwnStudents(owner).then((found) => {
      if (current) setStudents(found)
    })
    void fetchOwnGroups(owner).then((found) => {
      if (current) setGroups(found)
    })
    return () => {
      current = false
    }
  }, [owner, attempt])

  const options = [...(students ?? [])]
  // Учень уроку міг стати неактивним або перейти в групу.
  if (lesson?.student_id && !options.some(({ id }) => id === lesson.student_id))
    options.unshift({ id: lesson.student_id, name: lesson.name })

  const groupOptions = [...(groups ?? [])]
  // Поки групи завантажуються або якщо групу вже закрили.
  if (
    lesson?.group_id &&
    !groupOptions.some(({ id }) => id === lesson.group_id)
  )
    groupOptions.unshift({
      id: lesson.group_id,
      name: lesson.name,
      lesson_url: lesson.group_url,
    })

  const teacherOptions = (teachers ?? []).filter(
    ({ id, is_active }) => is_active || id === lesson?.teacher_id,
  )
  const transfers =
    forAdmin && lesson !== undefined && draft.teacherId !== lesson.teacher_id

  const change = (change: Partial<LessonDraft>) => {
    setBusy([])
    setDraft((current) => ({ ...current, ...change }))
    setErrors((current) => {
      const next = { ...current }
      for (const field of Object.keys(change)) {
        delete next[field as keyof LessonDraft]
      }
      return next
    })
  }
  const whose = forAdmin ? 'У викладача' : 'У вас'
  const noGroups = `${whose} поки немає активних груп`
  const noStudents = `${whose} поки немає активних індивідуальних учнів`
  const inSeries = Boolean(lesson?.series_id)
  const isGroup = draft.type === 'group'
  const firstStart = draft.weeks && fromKyivFields(draft.date, draft.time)
  const lastStart =
    firstStart &&
    addKyivWeeks(firstStart.toISOString(), Number(draft.weeks) - 1)
  const field = (name: keyof LessonDraft) => ({
    name,
    value: draft[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) =>
      change({ [name]: event.target.value }),
  })

  function changeType(type: LessonDraft['type']) {
    const minutes = type === 'trial' ? trialMinutes : ''
    // Пробний урок не повторюється.
    const weeks = type === 'trial' ? '' : draft.weeks
    const next: Partial<LessonDraft> = { type, weeks }
    if (!touched.current.minutes) next.minutes = minutes
    // Учня замінює група, і навпаки. Підставлене посилання вже не підходить.
    if ((type === 'group') !== isGroup) {
      chosenStudent.current = ''
      Object.assign(next, { studentId: '', groupId: '', groupUrl: '' })
      if (!touched.current.url) next.url = ''
    }
    change(next)
  }

  function changeTeacher(teacherId: string) {
    setStudents(undefined)
    setGroups(undefined)
    // Урок передають разом з учнем, а в новому списки вже інші.
    if (lesson) return change({ teacherId })
    chosenStudent.current = ''
    change({
      teacherId,
      studentId: '',
      groupId: '',
      groupUrl: '',
      ...(touched.current.url ? {} : { url: '' }),
    })
  }

  function changeGroup(groupId: string) {
    const groupUrl = groups?.find(({ id }) => id === groupId)?.lesson_url ?? ''
    // Власне посилання уроку лишаємо, посилання групи міняємо разом із нею.
    const own = touched.current.url && draft.url.trim() !== draft.groupUrl
    change({ groupId, groupUrl, ...(own ? {} : { url: groupUrl }) })
  }

  function changeStudent(studentId: string) {
    chosenStudent.current = studentId
    if (touched.current.url) return change({ studentId })
    change({ studentId, url: '' })
    if (!studentId) return
    void fetchLastUrl(studentId, owner).then((url) => {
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

  function savedText(changes: LessonChanges, following: boolean) {
    if (draft.weeks) {
      return `Додано ${plural(Number(draft.weeks), 'урок', 'уроки', 'уроків')}`
    }
    if (cancels(changes)) {
      return following ? 'Цей і наступні уроки скасовано' : 'Урок скасовано'
    }
    if (following) return 'Цей і наступні уроки змінено'
    return lesson ? 'Зміни збережено' : 'Урок додано'
  }

  /** following — «Цей і наступні», а не лише цей урок. */
  async function save(changes: LessonChanges, following = false) {
    setAsking(null)
    setMessage(undefined)
    setBusy([])
    setSaving(true)
    const {
      result,
      busy = [],
      students: busyStudents,
    }: SaveAnswer = lesson && following
      ? await updateSeries(lesson.id, changes)
      : draft.weeks
        ? await createSeries(Number(draft.weeks), changes)
        : await saveLesson(lesson?.id, changes)
    setSaving(false)
    if (result === 'saved') {
      showToast(savedText(changes, following))
      onSaved(draft.date)
      return
    }
    if (result === 'busy') return setBusy(busy)
    const found =
      result === 'members_busy'
        ? { time: `У цей час ${membersBusy(busyStudents)}.` }
        : (forAdmin ? adminProblems : problems)[result]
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

  /** Які з цих уроків поза робочими годинами. null — не вдалося перевірити. */
  async function findOffDates(changes: LessonChanges, choosing: boolean) {
    if (changes.status !== 'planned') return []
    // Якщо час і викладач ті самі, про них уже попереджали.
    if (
      lesson?.status === 'planned' &&
      !transfers &&
      Date.parse(lesson.starts_at) === Date.parse(changes.starts_at) &&
      Date.parse(lesson.ends_at) === Date.parse(changes.ends_at)
    ) {
      return []
    }
    const [schedule, following] = await Promise.all([
      fetchSchedule(owner),
      lesson && choosing ? fetchFollowing(lesson) : [],
    ])
    if (!schedule || !following) return null
    const { starts_at, ends_at } = changes
    const length = Date.parse(ends_at) - Date.parse(starts_at)
    const planned = [{ starts_at, ends_at }]
    if (lesson) {
      planned.push(...movedLessons(following, lesson, changes).slice(1))
    }
    for (let week = 1; week < Number(draft.weeks); week++) {
      const start = addKyivWeeks(starts_at, week)
      if (!start) continue
      planned.push({
        starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + length).toISOString(),
      })
    }
    return offLessons(schedule, planned)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setMessage(undefined)
    setBusy([])
    const { changes, errors: found } = checkDraft(draft, forAdmin)
    if (!changes) return showErrors(event.currentTarget, found)
    setErrors({})
    const choosing = lesson !== undefined && affectsSeries(lesson, draft)
    setSaving(true)
    const off = await findOffDates(changes, choosing)
    setSaving(false)
    if (!off) {
      return setMessage(
        `Не вдалося перевірити робочі години. ${connectionError}`,
      )
    }
    setOffDates(off)
    if (
      off.length > 0 ||
      cancels(changes) ||
      transfers ||
      choosing ||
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
    const choosing = lesson !== undefined && affectsSeries(lesson, draft)
    return (
      <Modal
        open
        onClose={close}
        title={
          cancelling
            ? 'Скасувати урок?'
            : choosing
              ? 'Які уроки змінити?'
              : transfers
                ? 'Передати урок іншому викладачу?'
                : offDates.length > 0
                  ? 'Поставити урок у неробочий час?'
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
              {choosing
                ? 'Лише цей урок'
                : cancelling
                  ? 'Скасувати урок'
                  : lesson
                    ? 'Зберегти зміни'
                    : 'Додати урок'}
            </Button>
            {choosing && (
              <Button
                variant={cancelling ? 'danger' : 'primary'}
                onClick={() => void save(asking, true)}
              >
                Цей і наступні
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          {offDates.length > 0 && <OffDates dates={offDates} />}
          {choosing && (
            <p>
              Цей урок повторюється щотижня. «Цей і наступні» не торкається
              минулих, проведених і скасованих уроків.
              {!cancelling &&
                ' Наступним передасться лише те, що ви змінили; приватна нотатка — ні.'}
            </p>
          )}
          {transfers && (
            <p>
              Урок перейде до іншого викладача разом із приватними нотатками:
              він їх побачить. Перевірте й посилання: у нового викладача воно
              може бути своє.
            </p>
          )}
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
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5"
      >
        <FormMessage error={message} />
        {busy.length > 0 && (
          <BusyDates
            title={
              lesson
                ? 'Жодного уроку не змінено. Ці дати не підходять:'
                : 'Жодного уроку не додано. Ці дати не підходять:'
            }
            dates={busy}
            forAdmin={forAdmin}
          />
        )}
        {forAdmin && (
          <Select
            label="Викладач"
            required
            {...field('teacherId')}
            onChange={(event) => changeTeacher(event.target.value)}
          >
            <option value="">Виберіть викладача</option>
            {teacherOptions.map(({ id, first_name, last_name }) => (
              <option key={id} value={id}>
                {first_name} {last_name}
              </option>
            ))}
          </Select>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Select
            label="Тип"
            disabled={inSeries || lesson?.type === 'group'}
            {...field('type')}
            onChange={(event) =>
              changeType(event.target.value as LessonDraft['type'])
            }
          >
            <option value="individual">{lessonTypes.individual}</option>
            <option value="trial">{lessonTypes.trial}</option>
            {/* Готовий урок не перетворюємо на груповий: створіть новий. */}
            {(!lesson || lesson.type === 'group') && (
              <option value="group">{lessonTypes.group}</option>
            )}
          </Select>
          {isGroup ? (
            <Select
              label="Група"
              required
              disabled={inSeries}
              hint={
                inSeries
                  ? 'У щотижневому уроці групу змінити не можна'
                  : groups?.length === 0
                    ? noGroups
                    : undefined
              }
              {...field('groupId')}
              onChange={(event) => changeGroup(event.target.value)}
            >
              <option value="">
                {owner === ''
                  ? 'Спершу виберіть викладача'
                  : groups === undefined
                    ? 'Завантаження…'
                    : 'Виберіть групу'}
              </option>
              {groupOptions.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          ) : (
            <Select
              label="Учень"
              required
              disabled={inSeries}
              hint={
                inSeries
                  ? 'У щотижневому уроці учня змінити не можна'
                  : students?.length === 0
                    ? noStudents
                    : undefined
              }
              {...field('studentId')}
              onChange={(event) => changeStudent(event.target.value)}
            >
              <option value="">
                {owner === ''
                  ? 'Спершу виберіть викладача'
                  : students === undefined
                    ? 'Завантаження…'
                    : 'Виберіть учня'}
              </option>
              {options.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          )}
        </div>
        {(isGroup ? groups : students) === null && (
          <div role="alert" className="space-y-3 text-label">
            <p>
              Не вдалося завантажити {isGroup ? 'групи' : 'учнів'}. Перевірте
              інтернет.
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setStudents(undefined)
                setGroups(undefined)
                setAttempt(attempt + 1)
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
        {!lesson && draft.type !== 'trial' && (
          <div className="space-y-3">
            <Checkbox
              label="Повторювати щотижня"
              name="repeat"
              checked={draft.weeks !== ''}
              onChange={(event) =>
                change({ weeks: event.target.checked ? '4' : '' })
              }
            />
            {draft.weeks && (
              <Select
                label="Скільки тижнів"
                hint={
                  lastStart
                    ? `Останній урок: ${formatStart(lastStart)}`
                    : 'Разом із першим уроком'
                }
                {...field('weeks')}
              >
                {Array.from({ length: 11 }, (_, index) => (
                  <option key={index} value={index + 2}>
                    {plural(index + 2, 'тиждень', 'тижні', 'тижнів')}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}
        <TextField
          label="Посилання на урок"
          type="url"
          placeholder="https://"
          hint={
            isGroup
              ? 'Підставлено посилання групи. Зміна діє лише для цього уроку або серії'
              : undefined
          }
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
