import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { formatDateTime } from '../../lib/dates'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { saveNote, type Note } from './students'

type Props = {
  studentId: string
  own?: Note
  others: Note[]
  text: string
  dirty: boolean
  onChange: (text: string) => void
  onSaved: (note: { id?: string; body: string }) => void
}

export function StudentNotes({
  studentId,
  own,
  others,
  text,
  dirty,
  onChange,
  onSaved,
}: Props) {
  const showToast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const body = text.trim()
    setSaving(true)
    setError(undefined)
    const saved = await saveNote(studentId, own?.id, body)
    setSaving(false)
    if (saved) {
      showToast(body || !own ? 'Нотатку збережено' : 'Нотатку прибрано')
      onSaved({ id: saved.id, body })
    } else setError(`Не вдалося зберегти нотатку. ${connectionError}`)
  }

  return (
    <section className="rounded-14 bg-yel/35 p-6">
      <h2 className="font-heading text-h3">Приватна нотатка</h2>
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-4 space-y-3"
      >
        <TextArea
          label="Ваша нотатка"
          value={text}
          maxLength={2000}
          rows={5}
          readOnly={saving}
          onChange={(event) => onChange(event.target.value)}
        />
        <p className="text-label">
          Бачать лише адміністратори. Учень і викладач її не бачать.
        </p>
        <FormMessage error={error} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={saving}>
            Зберегти нотатку
          </Button>
          {dirty && <p className="text-label">Є незбережені зміни</p>}
        </div>
      </form>
      {others.length > 0 && (
        <>
          <h3 className="mt-6 text-label font-bold">Інші нотатки</h3>
          <ul className="mt-2 space-y-4 text-label">
            {others.map((note) => (
              <li key={note.id}>
                <p className="wrap-anywhere whitespace-pre-line">{note.body}</p>
                <p className="mt-1">
                  {note.author &&
                    `${note.author.first_name} ${note.author.last_name}, `}
                  {formatDateTime(note.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
