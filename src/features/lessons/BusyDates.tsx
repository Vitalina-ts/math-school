import { useEffect, useRef } from 'react'
import { formatKyivFields } from '../../lib/dates'
import { membersBusy } from './lessonDraft'
import type { BusyDate } from './lessons'

const reasons: Record<Exclude<BusyDate['reason'], 'members'>, string> = {
  teacher: 'у вас уже є урок',
  student: 'учень зайнятий',
  group: 'у групи вже є урок',
  no_time: 'такого часу немає: переводять годинник',
}

type Props = {
  title: string
  dates: BusyDate[]
  /** Адміністратор ставить урок не собі. */
  forAdmin?: boolean
}

/** Список дат, через які серію не збережено. Отримує фокус, щоб його помітили. */
export function BusyDates({ title, dates, forAdmin }: Props) {
  const text = ({ reason, students }: BusyDate) => {
    if (reason === 'members') return membersBusy(students)
    if (reason === 'teacher' && forAdmin) return 'у викладача вже є урок'
    return reasons[reason]
  }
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
        {dates.map((date) => (
          <li key={date.at}>
            {formatKyivFields(date.at)} — {text(date)}
          </li>
        ))}
      </ul>
    </div>
  )
}
