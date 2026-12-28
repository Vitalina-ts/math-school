import { useEffect, useRef } from 'react'
import { formatKyivFields } from '../../lib/dates'
import type { BusyDate } from './lessons'

const reasons: Record<BusyDate['reason'], string> = {
  teacher: 'у вас уже є урок',
  student: 'учень зайнятий',
  no_time: 'такого часу немає: переводять годинник',
}

type Props = { title: string; dates: BusyDate[] }

/** Список дат, через які серію не збережено. Отримує фокус, щоб його помітили. */
export function BusyDates({ title, dates }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [dates])
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-14 border-2 border-redt p-4 text-label"
    >
      <p className="font-bold text-redt">{title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {dates.map(({ at, reason }) => (
          <li key={at}>
            {formatKyivFields(at)} — {reasons[reason]}
          </li>
        ))}
      </ul>
    </div>
  )
}
