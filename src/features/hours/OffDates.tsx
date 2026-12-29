import { formatStart } from '../../lib/dates'
import type { OffLesson } from './workingHours'

const reasons = {
  hours: 'неробочий час',
  time_off: 'відпустка або вихідний',
}

/** Попередження: ці уроки поза робочими годинами. Зберегти їх можна. */
export function OffDates({ dates }: { dates: OffLesson[] }) {
  return (
    <div className="rounded-14 bg-yel/35 p-4 text-label">
      <p className="font-bold">Поза робочими годинами викладача:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {dates.map(({ at, reason }) => (
          <li key={at}>
            {formatStart(at)} — {reasons[reason]}
          </li>
        ))}
      </ul>
    </div>
  )
}
