import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { connectionError, type Teacher } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import type { Student } from '../students/students'
import { LessonsWarning } from './LessonsWarning'
import { moveStudent } from './teachers'

const nobody = 'none'

type Props = {
  student: Student
  teacher: Teacher
  teachers: Teacher[]
  onClose: () => void
  onRemoved: () => void
  /** Учня тим часом уже передали. */
  onOutdated: () => void
}

/** Учня не видаляють: його передають іншому або лишають без викладача. */
export function RemoveStudentModal({
  student,
  teacher,
  teachers,
  onClose,
  onRemoved,
  onOutdated,
}: Props) {
  const showToast = useToast()
  const [next, setNext] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const name = `${student.first_name} ${student.last_name}`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (!next) {
      setFieldError('Виберіть, хто вестиме учня')
      const control = event.currentTarget.elements.namedItem('next')
      if (control instanceof HTMLElement) control.focus()
      return
    }
    setSaving(true)
    setError(undefined)
    const result = await moveStudent(
      student.id,
      teacher.id,
      next === nobody ? null : next,
    )
    setSaving(false)
    if (result === 'saved') {
      showToast(
        next === nobody
          ? `${name}: тепер без викладача`
          : `${name}: викладача змінено`,
      )
      onRemoved()
    } else if (result === 'changed') onOutdated()
    else setError(`Не вдалося прибрати учня. ${connectionError}`)
  }

  return (
    <Modal open onClose={onClose} title="Прибрати учня?">
      <form
        method="post"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-4"
      >
        <p className="wrap-anywhere">
          {teacher.first_name} {teacher.last_name} одразу перестане бачити учня:{' '}
          <strong>{name}</strong>. Акаунт, уроки, роботи й оцінки лишаться.
        </p>
        <LessonsWarning count={student.planned_lesson_count} />
        <Select
          label="Хто далі вестиме учня"
          name="next"
          required
          value={next}
          disabled={saving}
          error={fieldError}
          onChange={(event) => {
            setFieldError(undefined)
            setNext(event.target.value)
          }}
        >
          <option value="">Виберіть</option>
          {teachers
            .filter(({ id, is_active }) => is_active && id !== teacher.id)
            .map(({ id, first_name, last_name }) => (
              <option key={id} value={id}>
                {first_name} {last_name}
              </option>
            ))}
          <option value={nobody}>Поки що без викладача</option>
        </Select>
        <FormMessage error={error} />
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={onClose}>
            Скасувати
          </Button>
          <Button type="submit" variant="danger" loading={saving}>
            Прибрати
          </Button>
        </div>
      </form>
    </Modal>
  )
}
