import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Select, TextField } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { connectionError, type Teacher } from '../accounts/accounts'
import { plural } from '../accounts/accountText'
import { formatNames } from '../admin-leads/leadText'
import { FormMessage } from '../auth/FormMessage'
import { studentColors } from './studentColors'
import { checkDraft, type DraftErrors, type StudentDraft } from './studentDraft'
import { saveStudent, type Student, type StudentChanges } from './students'

/** Порядок полів на екрані: фокус переходить до першої помилки. */
const fieldOrder: (keyof StudentDraft)[] = [
  'firstName',
  'lastName',
  'grade',
  'goal',
  'phone',
  'telegram',
  'format',
  'teacherId',
]

type Props = {
  student: Student
  teachers: Teacher[]
  draft: StudentDraft
  dirty: boolean
  onChange: (draft: StudentDraft) => void
  onSaved: (changes: StudentChanges) => void
  /** Дані змінилися, доки сторінка була відкрита. */
  onOutdated: () => void
}

export function StudentForm({
  student,
  teachers,
  draft,
  dirty,
  onChange,
  onSaved,
  onOutdated,
}: Props) {
  const showToast = useToast()
  const [errors, setErrors] = useState<DraftErrors>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)

  const groupError =
    draft.format === 'individual' && student.group_name
      ? `Спершу заберіть учня з групи «${student.group_name}», а потім змініть формат.`
      : undefined
  const teacherLeaves =
    student.teacher_id !== null &&
    (draft.format === 'group' || draft.teacherId !== student.teacher_id)

  const field = (name: keyof StudentDraft) => ({
    name,
    value: draft[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setErrors({ ...errors, [name]: undefined })
      onChange({ ...draft, [name]: event.target.value })
    },
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    setMessage(undefined)
    const { changes, errors: found } = checkDraft(draft)
    setErrors(found)
    if (!changes || groupError) {
      const first = fieldOrder.find(
        (name) => found[name] || (name === 'format' && groupError),
      )
      const control = first && form.elements.namedItem(first)
      if (control instanceof HTMLElement) control.focus()
      return
    }

    setSaving(true)
    const result = await saveStudent(student.id, changes)
    setSaving(false)
    if (result === 'saved') {
      showToast('Зміни збережено')
      onSaved(changes)
    } else if (result === 'group') {
      setMessage('Учень зараз у групі. Спершу заберіть учня з групи.')
      onOutdated()
    } else if (result === 'teacher') {
      setErrors({ teacherId: 'Цей викладач недоступний. Виберіть іншого.' })
      onOutdated()
    } else if (result === 'missing') {
      setMessage('Учня не знайдено або вхід завершився. Оновіть сторінку.')
    } else setMessage(`Не вдалося зберегти. ${connectionError}`)
  }

  const customColor =
    student.color && !studentColors.some(({ value }) => value === student.color)
      ? [{ value: student.color, label: 'Теперішній', className: '' }]
      : []
  const colors = [
    { value: '', label: 'Без кольору', className: 'bg-white' },
    ...studentColors,
    ...customColor,
  ]

  return (
    <Card>
      <h2 className="font-heading text-h3">Дані учня</h2>
      <form
        method="post"
        noValidate
        autoComplete="off"
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-5"
      >
        {/* Поки зберігаємо, поля не змінюються: інакше нове загубилося б. */}
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Імʼя" required {...field('firstName')} />
            <TextField label="Прізвище" required {...field('lastName')} />
            <Select label="Клас" required {...field('grade')}>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </Select>
            <TextField label="Мета" {...field('goal')} />
            <TextField
              label="Телефон"
              type="tel"
              hint="Потрібен телефон або Telegram"
              {...field('phone')}
            />
            <TextField
              label="Telegram"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="@nick"
              {...field('telegram')}
            />
            <Select
              label="Формат"
              required
              {...field('format')}
              error={groupError}
            >
              {Object.entries(formatNames).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            {draft.format === 'individual' ? (
              <Select label="Викладач" required {...field('teacherId')}>
                <option value="">Виберіть викладача</option>
                {teachers
                  .filter(
                    ({ id, is_active }) =>
                      is_active || id === student.teacher_id,
                  )
                  .map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.first_name} {teacher.last_name}
                      {!teacher.is_active && ' (доступ вимкнено)'}
                    </option>
                  ))}
              </Select>
            ) : (
              <div className="text-label">
                <p className="font-medium">Викладач</p>
                <p className="mt-1.5 wrap-anywhere">
                  {student.group_name
                    ? `Викладача дає група «${student.group_name}»: ${student.group_teacher_name}.`
                    : 'Викладача дасть група, коли учня до неї додадуть.'}
                </p>
              </div>
            )}
          </div>
          {teacherLeaves && !groupError && (
            <div
              role="status"
              className="space-y-2 rounded-14 bg-paper p-4 text-label"
            >
              <p>
                Після збереження попередній викладач одразу перестане бачити
                учня. Старі уроки й роботи лишаться.
              </p>
              {student.planned_lesson_count > 0 && (
                <p className="font-bold">
                  За попереднім викладачем ще{' '}
                  {plural(
                    student.planned_lesson_count,
                    'майбутній урок',
                    'майбутні уроки',
                    'майбутніх уроків',
                  )}
                  . Викладача в них треба змінити окремо, у календарі.
                </p>
              )}
            </div>
          )}
          <fieldset>
            <legend className="text-label font-medium">
              Колір у календарі
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {colors.map(({ value, label, className }) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-10 border-2 border-line px-3 text-label has-checked:border-blue has-checked:bg-tab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name="color"
                    onChange={field('color').onChange}
                    value={value}
                    checked={draft.color === value}
                  />
                  <span
                    aria-hidden="true"
                    className={`size-5 rounded-7 border-2 border-bline ${className}`}
                    style={className ? undefined : { backgroundColor: value }}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </fieldset>
        <div className="mt-5 space-y-3">
          <FormMessage error={message} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" loading={saving}>
              Зберегти
            </Button>
            {dirty && <p className="text-label">Є незбережені зміни</p>}
          </div>
        </div>
      </form>
    </Card>
  )
}
