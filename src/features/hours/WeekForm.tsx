import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Checkbox, TextField } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { saveHours } from './hours'
import {
  fromWeekDraft,
  intervalError,
  type Interval,
  type WeekDraft,
  type WorkingHour,
} from './workingHours'

const days = [
  'Понеділок',
  'Вівторок',
  'Середа',
  'Четвер',
  'Пʼятниця',
  'Субота',
  'Неділя',
]
const firstInterval: Interval = { from: '09:00', to: '18:00' }

type Props = {
  week: WeekDraft
  dirty: boolean
  teacherId?: string
  onChange: (week: WeekDraft) => void
  onSaved: (hours: WorkingHour[]) => void
}

/** Звичайний тиждень: кожен день робочий або вихідний. */
export function WeekForm({ week, dirty, teacherId, onChange, onSaved }: Props) {
  const showToast = useToast()
  const [checked, setChecked] = useState(false)
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)

  const changeDay = (day: number, intervals: Interval[]) => {
    setMessage(undefined)
    onChange(week.map((old, index) => (index === day ? intervals : old)))
  }
  const change = (day: number, index: number, part: Partial<Interval>) =>
    changeDay(
      day,
      week[day].map((old, position) =>
        position === index ? { ...old, ...part } : old,
      ),
    )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = event.currentTarget
    setMessage(undefined)
    setChecked(true)
    for (const [day, intervals] of week.entries()) {
      const wrong = intervals.findIndex((_, index) =>
        intervalError(intervals, index),
      )
      if (wrong < 0) continue
      const field = form.elements.namedItem(`from-${day}-${wrong}`)
      if (field instanceof HTMLElement) field.focus()
      return
    }
    setSaving(true)
    const hours = fromWeekDraft(week)
    const saved = await saveHours(hours, teacherId)
    setSaving(false)
    if (!saved) {
      setMessage(`Не вдалося зберегти години. ${connectionError}`)
      return
    }
    setChecked(false)
    showToast('Робочі години збережено')
    onSaved(hours)
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className="rounded-14 border-2 border-line bg-white p-4 md:p-6"
    >
      <h2 className="text-h3">Звичайний тиждень</h2>
      <p className="mt-1 text-label text-dim">
        Час за Києвом. До кінця дня — 00:00.
      </p>
      <ul className="mt-3">
        {days.map((name, day) => {
          const intervals = week[day]
          return (
            <li key={name} className="border-t-2 border-line py-3">
              <div
                role="group"
                aria-label={name}
                className="grid gap-x-6 gap-y-2 sm:grid-cols-[9rem_minmax(0,1fr)]"
              >
                <Checkbox
                  label={name}
                  checked={intervals.length > 0}
                  onChange={(event) =>
                    changeDay(
                      day,
                      event.target.checked
                        ? // Зазвичай дні схожі: беремо години попереднього.
                          (week
                            .slice(0, day)
                            .filter((old) => old.length)
                            .at(-1) ?? [firstInterval])
                        : [],
                    )
                  }
                />
                {intervals.length === 0 ? (
                  <p className="flex min-h-11 items-center text-label text-dim">
                    Вихідний
                  </p>
                ) : (
                  <div className="space-y-3">
                    {intervals.map((interval, index) => {
                      const error = checked
                        ? intervalError(intervals, index)
                        : undefined
                      return (
                        <div key={index}>
                          <div className="flex flex-wrap items-end gap-3">
                            <div className="w-28">
                              <TextField
                                label="Від"
                                type="time"
                                name={`from-${day}-${index}`}
                                value={interval.from}
                                required
                                onChange={(event) =>
                                  change(day, index, {
                                    from: event.target.value,
                                  })
                                }
                              />
                            </div>
                            <div className="w-28">
                              <TextField
                                label="До"
                                type="time"
                                name={`to-${day}-${index}`}
                                value={interval.to}
                                required
                                onChange={(event) =>
                                  change(day, index, { to: event.target.value })
                                }
                              />
                            </div>
                            {intervals.length > 1 && (
                              <Button
                                variant="outline"
                                aria-label={`Прибрати проміжок ${index + 1}: ${name}`}
                                onClick={() =>
                                  changeDay(
                                    day,
                                    intervals.filter(
                                      (_, position) => position !== index,
                                    ),
                                  )
                                }
                              >
                                Прибрати
                              </Button>
                            )}
                          </div>
                          {error && (
                            <p
                              role="alert"
                              className="mt-1.5 text-label font-medium text-redt"
                            >
                              {error}
                            </p>
                          )}
                        </div>
                      )
                    })}
                    <Button
                      variant="soft"
                      aria-label={`Додати проміжок: ${name}`}
                      onClick={() =>
                        changeDay(day, [...intervals, { from: '', to: '' }])
                      }
                    >
                      Додати проміжок
                    </Button>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="mt-2 space-y-4 border-t-2 border-line pt-5">
        {week.every((day) => day.length === 0) && (
          <p className="text-label">
            Години не задано, тож попереджень про неробочий час немає.
          </p>
        )}
        <FormMessage error={message} />
        <Button type="submit" loading={saving} disabled={!dirty}>
          Зберегти години
        </Button>
      </div>
    </form>
  )
}
