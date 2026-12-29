import { useEffect, useId, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { FormMessage } from '../auth/FormMessage'
import { formatMoney, moneyField, parseMoney } from './payments'
import { fetchLessonPrice, saveLessonPrice } from './paymentsApi'

/** Ціна уроку в профілі учня. Вікно окреме, щоб не плутати з даними учня. */
export function LessonPrice({ studentId }: { studentId: string }) {
  const formId = useId()
  const toast = useToast()
  // undefined — завантажується, null — не вдалося.
  const [price, setPrice] = useState<number | null>()
  const [attempt, setAttempt] = useState(0)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [fieldError, setFieldError] = useState<string>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let current = true
    void fetchLessonPrice(studentId).then((value) => {
      if (current) setPrice(value)
    })
    return () => {
      current = false
    }
  }, [studentId, attempt])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const field = event.currentTarget.elements.namedItem('price')
    if (!(field instanceof HTMLInputElement)) return
    const next = parseMoney(field.value)
    setMessage(undefined)
    if (!next || next < 100) {
      setFieldError('Впишіть суму в гривнях, наприклад 350')
      field.focus()
      return
    }
    setFieldError(undefined)
    setSaving(true)
    const failure = await saveLessonPrice(studentId, next)
    setSaving(false)
    if (failure) return setMessage(failure)
    setPrice(next)
    setOpen(false)
    toast('Ціну змінено')
  }

  return (
    <section className="rounded-14 border-2 border-line bg-white p-6">
      <h2 className="font-heading text-h3">Ціна уроку</h2>
      {price === undefined && (
        <p role="status" className="mt-3">
          Завантаження…
        </p>
      )}
      {price === null && (
        <div role="alert" className="mt-3">
          <p className="mb-4">
            Не вдалося завантажити ціну. Перевірте інтернет.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setPrice(undefined)
              setAttempt(attempt + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {typeof price === 'number' && (
        <>
          <p className="mt-3 text-lead font-bold">{formatMoney(price)}</p>
          <p className="mt-1 mb-4 text-label">
            Бачать лише адміністратори. Учень і викладач її не бачать.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setFieldError(undefined)
              setMessage(undefined)
              setOpen(true)
            }}
          >
            Змінити ціну
          </Button>
          <Modal
            open={open}
            title="Ціна уроку"
            onClose={() => {
              if (!saving) setOpen(false)
            }}
            actions={
              <>
                <Button type="submit" form={formId} loading={saving}>
                  Зберегти
                </Button>
                <Button
                  variant="outline"
                  disabled={saving}
                  onClick={() => setOpen(false)}
                >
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
              className="space-y-4"
            >
              <TextField
                key={price}
                label="Ціна за урок, грн"
                name="price"
                inputMode="decimal"
                required
                defaultValue={moneyField(price)}
                hint="Те, що вже нараховано, не зміниться"
                error={fieldError}
              />
              <FormMessage error={message} />
            </form>
          </Modal>
        </>
      )}
    </section>
  )
}
