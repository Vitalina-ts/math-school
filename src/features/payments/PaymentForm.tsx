import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Select, TextArea, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { FormMessage } from '../auth/FormMessage'
import {
  balanceText,
  moneyField,
  packagePrice,
  parsePayment,
  paymentFieldOrder,
  type Overview,
  type PaymentErrors,
  type PaymentKind,
} from './payments'
import { addPayment } from './paymentsApi'

type Props = {
  open: boolean
  students: Overview['students']
  packages: Overview['packages']
  /** Сьогодні за Києвом: «2026-12-29». */
  today: string
  onClose: () => void
  onSaved: () => void
}

export function PaymentForm({
  open,
  students,
  packages,
  today,
  onClose,
  onSaved,
}: Props) {
  const formId = useId()
  const toast = useToast()
  const [studentId, setStudentId] = useState('')
  const [kind, setKind] = useState<PaymentKind>('lessons')
  const [errors, setErrors] = useState<PaymentErrors>({})
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)
  const id = useRef<string>(null)

  const student = students.find((row) => row.id === studentId)
  // Повертають заняття одного пакета, тож більше, ніж у ньому, не вибрати.
  const lessonsLeft = Math.max(
    0,
    ...packages
      .filter((row) => row.student_id === studentId)
      .map((row) => row.lessons_left),
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    const data = new FormData(form)
    const showErrors = (found: PaymentErrors) => {
      setErrors(found)
      const first = paymentFieldOrder.find((name) => found[name])
      const field = first && form.elements.namedItem(first)
      if (field instanceof HTMLElement) field.focus()
    }
    const { fields, errors: found } = parsePayment(
      (name) => String(data.get(name) ?? ''),
      today,
    )
    setMessage(undefined)
    showErrors(found)
    if (!fields) return

    id.current ??= crypto.randomUUID()
    setSaving(true)
    const failure = await addPayment(id.current, fields)
    setSaving(false)
    if (failure) {
      if (failure.exists) {
        id.current = null
        onSaved()
      }
      setMessage(failure.message)
      if (failure.errors) showErrors(failure.errors)
      return
    }
    id.current = null
    form.reset()
    setStudentId('')
    setKind('lessons')
    toast(fields.kind === 'refund' ? 'Повернення записано' : 'Платіж записано')
    onClose()
    onSaved()
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose()
      }}
      title="Новий платіж"
      actions={
        <>
          <Button type="submit" form={formId} loading={saving}>
            Записати
          </Button>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Закрити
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
        <Select
          label="Учень"
          name="student_id"
          required
          value={studentId}
          onChange={(event) => setStudentId(event.target.value)}
          hint={student && balanceText(student.balance)}
          error={errors.student_id}
        >
          <option value="">Виберіть учня</option>
          {students.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </Select>
        <Select
          label="За що"
          name="kind"
          required
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as PaymentKind)
            setErrors({})
          }}
          error={errors.kind}
        >
          <option value="lessons">Уроки або доплата за пакет</option>
          <option value="package">Новий пакет, 8 занять</option>
          <option value="refund">Повернення грошей учневі</option>
        </Select>
        {kind === 'package' && (
          <TextField
            label="Ціна пакета, грн"
            name="package_price"
            inputMode="decimal"
            required
            defaultValue={moneyField(packagePrice)}
            hint="Якщо сплачено менше, решта стане боргом"
            error={errors.package_price}
          />
        )}
        {kind === 'refund' && lessonsLeft > 0 && (
          <Select
            // Інший учень — інший пакет.
            key={studentId}
            label="Скільки занять пакета учень віддає"
            name="return_lessons"
            defaultValue="0"
            hint="Ці заняття зникнуть із пакета"
            error={errors.return_lessons}
          >
            {Array.from({ length: lessonsLeft + 1 }, (_, count) => (
              <option key={count}>{count}</option>
            ))}
          </Select>
        )}
        <TextField
          key={kind}
          label={kind === 'refund' ? 'Сума повернення, грн' : 'Сплачено, грн'}
          name="amount"
          inputMode="decimal"
          required
          defaultValue={kind === 'package' ? moneyField(packagePrice) : ''}
          error={errors.amount}
        />
        <TextField
          label="Дата"
          name="paid_on"
          type="date"
          required
          min="2020-01-01"
          max={today}
          defaultValue={today}
          error={errors.paid_on}
        />
        <TextArea
          label="Примітка (необовʼязково)"
          name="note"
          maxLength={500}
          rows={2}
          hint="Її бачать лише адміністратори"
          error={errors.note}
        />
        <FormMessage error={message} />
      </form>
    </Modal>
  )
}
