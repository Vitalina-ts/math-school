import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Select, TextArea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { formatDay, formatPeriod, formatTimes } from '../../lib/dates'
import {
  askReschedule,
  fetchSlots,
  moveErrors,
  type MoveRole,
  type Slots,
} from './reschedule'
import { slotsByDay } from './rescheduleRules'

type Props = {
  lesson: { id: string; starts_at: string; ends_at: string }
  role: MoveRole
  /** Запит іншої сторони, замість якого пропонуємо свій час. */
  answerTo?: string
  onClose: () => void
  onSaved: () => void
}

/** Екран «Перенести урок»: старий час, день, вільний час і причина. */
export function RescheduleForm({
  lesson,
  role,
  answerTo,
  onClose,
  onSaved,
}: Props) {
  // undefined — завантажується, null — не вдалося.
  const [found, setFound] = useState<Slots | null>()
  const [attempt, setAttempt] = useState(0)
  const [day, setDay] = useState('')
  const [start, setStart] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const toast = useToast()

  useEffect(() => {
    let current = true
    void fetchSlots(lesson.id).then((slots) => {
      if (current) setFound(slots)
    })
    return () => {
      current = false
    }
  }, [lesson.id, attempt])
  useEffect(() => {
    if (error) errorRef.current?.focus()
  }, [error])

  const days = slotsByDay(found?.result === 'ok' ? found.slots : [])
  const shownDay = days.has(day) ? day : ([...days.keys()][0] ?? '')
  const length = Date.parse(lesson.ends_at) - Date.parse(lesson.starts_at)
  const endOf = (slot: string) =>
    new Date(Date.parse(slot) + length).toISOString()
  const ready = days.size > 0

  function reload() {
    setFound(undefined)
    setAttempt((value) => value + 1)
  }

  async function submit() {
    if (!start) {
      setError('Виберіть новий час')
      return
    }
    setError('')
    setSaving(true)
    const result = await askReschedule(
      lesson.id,
      start,
      reason.trim(),
      answerTo,
    )
    setSaving(false)
    if (result === 'saved') {
      toast('Запит надіслано. Доки немає згоди, діє старий час.')
      onSaved()
      return
    }
    if (result === 'busy') {
      setError('Цей час щойно зайняли. Виберіть інший.')
      setStart('')
      reload()
    } else setError(moveErrors[result])
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={answerTo ? 'Запропонувати інший час' : 'Перенести урок'}
      actions={
        <>
          {ready && (
            <Button loading={saving} onClick={() => void submit()}>
              Надіслати запит
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {ready ? 'Скасувати' : 'Закрити'}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 text-label">
        <div className="rounded-14 bg-paper p-4">
          <p className="text-dim">Зараз урок</p>
          <p className="mt-0.5 font-bold">
            {formatPeriod(lesson.starts_at, lesson.ends_at)}
          </p>
        </div>
        {error && (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className="font-medium text-redt"
          >
            {error}
          </p>
        )}
        {found === undefined && <p role="status">Шукаємо вільний час…</p>}
        {found === null && (
          <div role="alert">
            <p className="mb-4">
              Не вдалося завантажити вільний час. Перевірте інтернет.
            </p>
            <Button onClick={reload}>Спробувати ще раз</Button>
          </div>
        )}
        {found?.result === 'missing' && (
          <p role="alert">{moveErrors.missing}</p>
        )}
        {found?.result === 'no_hours' &&
          (role === 'student' ? (
            <p>
              Викладач ще не вказав робочих годин, тому вибрати час тут не
              можна. Напишіть викладачеві й домовтеся про інший час.
            </p>
          ) : (
            <p>
              Щоб вибрати час, спершу задайте{' '}
              <Link
                to="/teacher/hours"
                className="font-bold text-blue underline"
              >
                робочі години
              </Link>
              .
            </p>
          ))}
        {found?.result === 'ok' && !ready && (
          <p>
            На найближчі 30 днів вільного часу немає.
            {role === 'student' && ' Напишіть викладачеві.'}
          </p>
        )}
        {ready && (
          <>
            <Select
              label="День"
              value={shownDay}
              onChange={(event) => {
                setDay(event.target.value)
                setStart('')
              }}
            >
              {[...days.keys()].map((date) => (
                <option key={date} value={date}>
                  {formatDay(date)}
                </option>
              ))}
            </Select>
            <fieldset>
              <legend className="mb-1.5 font-medium">
                Вільний час (за Києвом)
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {days.get(shownDay)?.map((slot) => (
                  <label
                    key={slot}
                    className="flex min-h-11 cursor-pointer items-center justify-center rounded-10 border-2 border-bline bg-white px-2 text-center font-bold has-checked:border-blue has-checked:bg-blue has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
                  >
                    <input
                      type="radio"
                      name="start"
                      value={slot}
                      checked={start === slot}
                      onChange={() => {
                        setStart(slot)
                        setError('')
                      }}
                      className="sr-only"
                    />
                    {formatTimes(slot, endOf(slot))}
                  </label>
                ))}
              </div>
            </fieldset>
            <TextArea
              label="Причина (за бажанням)"
              hint={
                role === 'student'
                  ? 'Її побачить викладач.'
                  : 'Її побачить учень.'
              }
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </>
        )}
      </div>
    </Modal>
  )
}
