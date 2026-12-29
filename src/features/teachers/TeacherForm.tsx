import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { TextField } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { connectionError, type Teacher } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { checkName, type NameDraft } from './nameDraft'
import { saveTeacherName } from './teachers'

type Props = {
  teacher: Teacher
  draft: NameDraft
  dirty: boolean
  onChange: (draft: NameDraft) => void
  onSaved: (name: { first_name: string; last_name: string }) => void
}

export function TeacherForm({
  teacher,
  draft,
  dirty,
  onChange,
  onSaved,
}: Props) {
  const showToast = useToast()
  const [errors, setErrors] = useState<Partial<NameDraft>>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)

  const field = (name: keyof NameDraft) => ({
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
    const { name, errors: found } = checkName(draft)
    setErrors(found)
    if (!name) {
      const control = form.elements.namedItem(
        found.firstName ? 'firstName' : 'lastName',
      )
      if (control instanceof HTMLElement) control.focus()
      return
    }
    setSaving(true)
    const saved = await saveTeacherName(teacher.id, name)
    setSaving(false)
    if (saved) {
      showToast('Зміни збережено')
      onSaved(name)
    } else setMessage(`Не вдалося зберегти. ${connectionError}`)
  }

  return (
    <Card>
      <h2 className="font-heading text-h3">Дані викладача</h2>
      <form
        method="post"
        noValidate
        autoComplete="off"
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-5"
      >
        {/* Поки зберігаємо, поля не змінюються: інакше нове загубилося б. */}
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <TextField label="Імʼя" required {...field('firstName')} />
          <TextField label="Прізвище" required {...field('lastName')} />
        </fieldset>
        <div className="mt-5 text-label">
          <p className="font-medium">Пошта для входу</p>
          <p className="mt-1.5 wrap-anywhere">{teacher.email}</p>
          <p className="mt-1.5 text-dim">Змінити її тут не можна.</p>
        </div>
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
