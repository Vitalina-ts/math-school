import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Select } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { addKyivWeeks, formatStart, toKyivFields } from '../../lib/dates'
import { plural } from '../accounts/accountText'
import { connectionError } from '../accounts/accounts'
import { fetchSchedule } from '../hours/hours'
import { OffDates } from '../hours/OffDates'
import { offLessons, type Schedule } from '../hours/workingHours'
import { BusyDates } from './BusyDates'
import {
  extendSeries,
  fetchLastInSeries,
  type BusyDate,
  type SeriesEnd,
} from './lessons'

type Props = {
  seriesId: string
  name: string
  forAdmin?: boolean
  onClose: () => void
  /** Дата першого нового уроку. */
  onSaved: (date: string) => void
}

/** Додає тижні після останнього уроку серії. */
export function ExtendSeries({
  seriesId,
  name,
  forAdmin,
  onClose,
  onSaved,
}: Props) {
  const showToast = useToast()
  // undefined — ще завантажується, null — не вдалося.
  const [last, setLast] = useState<SeriesEnd | null>()
  const [schedule, setSchedule] = useState<Schedule>()
  const [openedAt] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(0)
  const [weeks, setWeeks] = useState('4')
  const [busy, setBusy] = useState<BusyDate[]>([])
  const [message, setMessage] = useState<string>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let current = true
    void fetchLastInSeries(seriesId).then(async (found) => {
      // Без робочих годин не знаємо, про що попередити.
      const hours = found && (await fetchSchedule(found.teacher_id))
      if (!current) return
      setSchedule(hours ?? undefined)
      setLast(hours ? found : null)
    })
    return () => {
      current = false
    }
  }, [seriesId, attempt])

  const count = Number(weeks)
  const dates = last
    ? Array.from({ length: count }, (_, index) =>
        addKyivWeeks(last.starts_at, index + 1),
      )
    : []
  const [first] = dates
  const length = last
    ? Date.parse(last.ends_at) - Date.parse(last.starts_at)
    : 0
  const offDates = schedule
    ? offLessons(
        schedule,
        dates.flatMap((date) =>
          date
            ? [
                {
                  starts_at: date.toISOString(),
                  ends_at: new Date(date.getTime() + length).toISOString(),
                },
              ]
            : [],
        ),
      )
    : []

  function reload() {
    setLast(undefined)
    setMessage(undefined)
    setBusy([])
    setAttempt(attempt + 1)
  }

  async function save() {
    if (!last || saving) return
    setMessage(undefined)
    setBusy([])
    setSaving(true)
    const { result, busy } = await extendSeries(seriesId, last.id, count)
    setSaving(false)
    if (result === 'saved') {
      showToast(`Додано ${plural(count, 'урок', 'уроки', 'уроків')}`)
      onSaved(toKyivFields(first ?? last.starts_at).date)
    } else if (result === 'busy') setBusy(busy)
    else if (result === 'extended') {
      reload()
      setMessage('Серію вже продовжили. Перевірте нові дати.')
    } else if (result === 'teacher') {
      setMessage(
        'Цього учня чи групу веде вже інший викладач. Спершу передайте йому останній урок серії.',
      )
    } else if (result === 'missing') {
      setMessage('Цю серію вже не можна продовжити. Оновіть сторінку.')
    } else setMessage(`Не вдалося продовжити серію. ${connectionError}`)
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose()
      }}
      title="Продовжити серію"
      actions={
        <>
          {last && (
            <Button loading={saving} onClick={() => void save()}>
              Додати {plural(count, 'урок', 'уроки', 'уроків')}
            </Button>
          )}
          {last === null && <Button onClick={reload}>Спробувати ще раз</Button>}
          <Button variant="outline" onClick={onClose}>
            Закрити
          </Button>
        </>
      }
    >
      <div className="space-y-5 text-label">
        <div role="status">
          {last === undefined && <p>Завантаження…</p>}
          {last && (
            <p>
              <b>{name}</b>. Останній урок: {formatStart(last.starts_at)}.
            </p>
          )}
        </div>
        <div role="alert">
          {last === null && (
            <p>Не вдалося завантажити серію. Перевірте інтернет.</p>
          )}
          {message && <p className="font-medium text-redt">{message}</p>}
        </div>
        {busy.length > 0 && (
          <BusyDates
            title="Жодного уроку не додано. Ці дати не підходять:"
            dates={busy}
            forAdmin={forAdmin}
          />
        )}
        {last && (
          <>
            <Select
              label="Скільки тижнів додати"
              value={weeks}
              onChange={(event) => {
                setWeeks(event.target.value)
                setBusy([])
              }}
            >
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {plural(index + 1, 'тиждень', 'тижні', 'тижнів')}
                </option>
              ))}
            </Select>
            <div>
              <p className="font-bold">Нові уроки</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {dates.map((date, index) => (
                  <li key={index}>
                    {date
                      ? formatStart(date)
                      : 'Такого часу немає: переводять годинник'}
                  </li>
                ))}
              </ul>
            </div>
            {offDates.length > 0 && <OffDates dates={offDates} />}
            {first && first.getTime() < openedAt && (
              <p>Зверніть увагу: частина цих дат уже минула.</p>
            )}
            <p className="text-dim">
              Тривалість і посилання будуть як в останнього уроку. Тему можна
              додати потім.
            </p>
          </>
        )}
      </div>
    </Modal>
  )
}
