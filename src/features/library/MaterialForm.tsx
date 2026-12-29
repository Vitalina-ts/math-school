import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Select, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { homeworkFileError, homeworkFileTypes } from '../../lib/homeworkFiles'
import { FormMessage } from '../auth/FormMessage'
import { addMaterial, updateMaterial } from './library'
import {
  kindNames,
  levelNames,
  parseMaterial,
  sameTopic,
  type Material,
  type MaterialErrors,
} from './materials'

const fieldOrder = [
  'title',
  'topic',
  'grade_from',
  'grade_to',
  'kind',
  'level',
  'source',
  'file',
] as const
const grades = Array.from({ length: 12 }, (_, index) => index + 1)

type Props = {
  open: boolean
  /** Немає — додаємо новий. */
  material?: Material
  topics: string[]
  onClose: () => void
  onSaved: () => void
}

export function MaterialForm({
  open,
  material,
  topics,
  onClose,
  onSaved,
}: Props) {
  const formId = useId()
  const topicsId = useId()
  const toast = useToast()
  const [errors, setErrors] = useState<MaterialErrors>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)
  // Номер нового матеріалу. Інший файл — інший номер.
  const draft = useRef<{ id: string; file: File }>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const data = new FormData(form)
    const { fields, errors: found } = parseMaterial((name) =>
      String(data.get(name) ?? ''),
    )
    const file = data.get('file')
    const chosen = file instanceof File && file.name ? file : undefined
    if (!material)
      found.file = chosen ? homeworkFileError(chosen) : 'Виберіть файл'
    setErrors(found)
    setMessage(undefined)
    const first = fieldOrder.find((name) => found[name])
    if (first) {
      const field = form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    if (!fields) return

    const values = { ...fields, topic: sameTopic(topics, fields.topic) }
    setSaving(true)
    let failure: string | undefined
    if (material) failure = await updateMaterial(material.id, values)
    else if (chosen) {
      const old = draft.current
      if (
        old?.file.name !== chosen.name ||
        old.file.size !== chosen.size ||
        old.file.lastModified !== chosen.lastModified
      )
        draft.current = { id: crypto.randomUUID(), file: chosen }
      failure = await addMaterial(draft.current!.id, values, chosen)
    }
    setSaving(false)
    if (failure) return setMessage(failure)
    if (!material) {
      form.reset()
      draft.current = null
    }
    toast(material ? 'Матеріал змінено' : 'Матеріал додано')
    onClose()
    onSaved()
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose()
      }}
      title={material ? 'Змінити матеріал' : 'Додати матеріал'}
      actions={
        <>
          <Button type="submit" form={formId} loading={saving}>
            {material ? 'Зберегти' : 'Додати матеріал'}
          </Button>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Скасувати
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        autoComplete="off"
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5"
      >
        <TextField
          label="Назва"
          name="title"
          maxLength={200}
          required
          defaultValue={material?.title}
          error={errors.title}
        />
        <TextField
          label="Тема"
          name="topic"
          maxLength={100}
          required
          list={topicsId}
          hint="Виберіть із підказок або впишіть нову"
          defaultValue={material?.topic}
          error={errors.topic}
        />
        <datalist id={topicsId}>
          {topics.map((topic) => (
            <option key={topic} value={topic} />
          ))}
        </datalist>
        <div className="grid grid-cols-2 items-start gap-4">
          <Select
            label="Клас від"
            name="grade_from"
            required
            defaultValue={material?.grade_from ?? ''}
            error={errors.grade_from}
          >
            <option value="">—</option>
            {grades.map((grade) => (
              <option key={grade}>{grade}</option>
            ))}
          </Select>
          <Select
            label="Клас до"
            name="grade_to"
            required
            defaultValue={material?.grade_to ?? ''}
            error={errors.grade_to}
          >
            <option value="">—</option>
            {grades.map((grade) => (
              <option key={grade}>{grade}</option>
            ))}
          </Select>
        </div>
        <Select
          label="Тип"
          name="kind"
          required
          defaultValue={material?.kind ?? ''}
          error={errors.kind}
        >
          <option value="">Виберіть тип</option>
          {Object.entries(kindNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Select>
        <Select
          label="Складність"
          name="level"
          required
          defaultValue={material?.level ?? ''}
          error={errors.level}
        >
          <option value="">Виберіть складність</option>
          {Object.entries(levelNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Select>
        <TextField
          label="Автор або джерело"
          name="source"
          maxLength={200}
          required
          defaultValue={material?.source}
          error={errors.source}
        />
        {material ? (
          <p className="text-label wrap-anywhere text-dim">
            Файл: {material.file_name}. Замінити його не можна, бо він може бути
            в домашніх завданнях. Новий файл додайте як новий матеріал.
          </p>
        ) : (
          <TextField
            label="Файл"
            name="file"
            type="file"
            required
            accept={homeworkFileTypes.join(',')}
            hint="JPEG, PNG, WebP або PDF до 10 МБ. Додавайте лише те, що школа має право використовувати."
            error={errors.file}
          />
        )}
        <FormMessage error={message} />
      </form>
    </Modal>
  )
}
