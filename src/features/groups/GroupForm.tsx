import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Select, TextField } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { connectionError, type Teacher } from '../accounts/accounts'
import { plural } from '../accounts/accountText'
import { FormMessage } from '../auth/FormMessage'
import { ColorPicker } from '../students/ColorPicker'
import { checkDraft, type GroupDraft, type GroupErrors } from './groupDraft'
import { saveGroup, type Group } from './groups'

type Props = {
  /** Немає — створюємо нову. */
  group?: Group
  teachers: Teacher[]
  draft: GroupDraft
  dirty: boolean
  onChange: (draft: GroupDraft) => void
  onSaved: (id: string) => Promise<void>
}

export function GroupForm({
  group,
  teachers,
  draft,
  dirty,
  onChange,
  onSaved,
}: Props) {
  const showToast = useToast()
  const [errors, setErrors] = useState<GroupErrors>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)
  const options = teachers.filter(
    ({ id, is_active }) => is_active || id === group?.teacher_id,
  )

  const field = (name: 'name' | 'teacherId' | 'lessonUrl') => ({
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
    if (!changes) {
      const first = (['name', 'teacherId', 'lessonUrl'] as const).find(
        (name) => found[name],
      )
      const control = first && form.elements.namedItem(first)
      if (control instanceof HTMLElement) control.focus()
      return
    }

    setSaving(true)
    const { result, id } = await saveGroup(group?.id, changes)
    if (result === 'saved' && id) {
      showToast(group ? 'Зміни збережено' : 'Групу створено')
      await onSaved(id)
    } else if (result === 'teacher') {
      setErrors({ teacherId: 'Цей викладач недоступний. Виберіть іншого.' })
    } else if (result === 'missing') {
      setMessage('Групу не знайдено або вхід завершився. Оновіть сторінку.')
    } else setMessage(`Не вдалося зберегти. ${connectionError}`)
    setSaving(false)
  }

  return (
    <form
      method="post"
      noValidate
      autoComplete="off"
      onSubmit={(event) => void handleSubmit(event)}
    >
      {/* Поки зберігаємо, поля не змінюються: інакше нове загубилося б. */}
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        <TextField label="Назва" required {...field('name')} />
        <div className="grid gap-5 sm:max-md:grid-cols-2 lg:grid-cols-2">
          <Select
            label="Викладач"
            required
            hint={
              options.length === 0
                ? 'Спершу запросіть викладача в розділі «Викладачі»'
                : undefined
            }
            {...field('teacherId')}
          >
            <option value="">Виберіть викладача</option>
            {options.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.first_name} {teacher.last_name}
                {!teacher.is_active && ' (доступ вимкнено)'}
              </option>
            ))}
          </Select>
          <TextField
            label="Посилання на урок"
            type="url"
            placeholder="https://"
            {...field('lessonUrl')}
          />
        </div>
        {group && draft.teacherId !== group.teacher_id && (
          <div
            role="status"
            className="space-y-2 rounded-14 bg-paper p-4 text-label"
          >
            <p>
              Після збереження попередній викладач одразу перестане бачити групу
              та її учнів. Старі уроки й роботи лишаться.
            </p>
            {group.teacher_lesson_count > 0 && (
              <p className="font-bold">
                За попереднім викладачем ще{' '}
                {plural(
                  group.teacher_lesson_count,
                  'майбутній урок',
                  'майбутні уроки',
                  'майбутніх уроків',
                )}
                . Викладача в них треба змінити окремо, у календарі.
              </p>
            )}
          </div>
        )}
        <ColorPicker
          value={draft.color}
          saved={group?.color ?? null}
          onChange={(color) => onChange({ ...draft, color })}
        />
      </fieldset>
      <div className="mt-5 space-y-3">
        <FormMessage error={message} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={saving}>
            {group ? 'Зберегти' : 'Створити групу'}
          </Button>
          {dirty && <p className="text-label">Є незбережені зміни</p>}
        </div>
      </div>
    </form>
  )
}
