import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { formatDay, toKyivFields } from '../../lib/dates'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { addTimeOff, removeTimeOff } from './hours'
import type { TimeOff } from './workingHours'

const dates = ({ starts_on, ends_on }: TimeOff) =>
  starts_on === ends_on
    ? formatDay(starts_on)
    : `${formatDay(starts_on)} – ${formatDay(ends_on)}`

type Props = {
  timeOff: TimeOff[]
  teacherId?: string
  onChange: (timeOff: TimeOff[]) => void
}

/** Відпустка й окремі вихідні. Зберігаються одразу. */
export function TimeOffForm({ timeOff, teacherId, onChange }: Props) {
  const showToast = useToast()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [errors, setErrors] = useState<{ from?: string; to?: string }>({})
  const [message, setMessage] = useState<string>()
  const [busy, setBusy] = useState<string>()

  const today = toKyivFields(new Date()).date
  const current = timeOff.filter(({ ends_on }) => ends_on >= today)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setMessage(undefined)
    const found = {
      from: from ? undefined : 'Вкажіть перший день',
      to: !to
        ? 'Вкажіть останній день'
        : to < today
          ? 'Ці дні вже минули'
          : from && to < from
            ? 'Останній день раніше за перший'
            : undefined,
    }
    setErrors(found)
    if (found.from || found.to) {
      const field = event.currentTarget.elements.namedItem(
        found.from ? 'off-from' : 'off-to',
      )
      if (field instanceof HTMLElement) field.focus()
      return
    }
    setBusy('add')
    const added = await addTimeOff({ starts_on: from, ends_on: to }, teacherId)
    setBusy(undefined)
    if (added === 'overlap') {
      return setErrors({ from: 'Частина цих днів уже є у списку' })
    }
    if (!added) return setMessage(`Не вдалося додати дні. ${connectionError}`)
    setFrom('')
    setTo('')
    showToast('Вихідні додано')
    onChange(
      [...timeOff, added].sort((a, b) =>
        a.starts_on.localeCompare(b.starts_on),
      ),
    )
  }

  async function remove(item: TimeOff) {
    if (busy) return
    setMessage(undefined)
    setBusy(item.id)
    const removed = await removeTimeOff(item.id)
    setBusy(undefined)
    if (!removed) {
      return setMessage(`Не вдалося видалити дні. ${connectionError}`)
    }
    showToast('Вихідні видалено')
    onChange(timeOff.filter(({ id }) => id !== item.id))
  }

  return (
    <section
      aria-labelledby="time-off"
      className="rounded-14 border-2 border-line bg-white p-4 md:p-6"
    >
      <h2 id="time-off" className="text-h3">
        Відпустка й вихідні
      </h2>
      <p className="mt-1 text-label text-dim">
        У ці дні години звичайного тижня не діють. Уроки не скасовуються.
      </p>
      {current.length > 0 ? (
        <ul className="mt-3">
          {current.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line py-2.5 text-label"
            >
              <span className="font-bold">{dates(item)}</span>
              <Button
                variant="outline"
                loading={busy === item.id}
                aria-label={`Видалити: ${dates(item)}`}
                onClick={() => void remove(item)}
              >
                Видалити
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-label">Відпустку ще не додано.</p>
      )}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-3 space-y-4 border-t-2 border-line pt-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Перший день"
            type="date"
            name="off-from"
            value={from}
            error={errors.from}
            onChange={(event) => {
              setFrom(event.target.value)
              setErrors({})
            }}
          />
          <TextField
            label="Останній день"
            type="date"
            name="off-to"
            min={from || undefined}
            value={to}
            error={errors.to}
            onChange={(event) => {
              setTo(event.target.value)
              setErrors({})
            }}
          />
        </div>
        <FormMessage error={message} />
        <Button type="submit" variant="outline" loading={busy === 'add'}>
          Додати вихідні
        </Button>
      </form>
    </section>
  )
}
