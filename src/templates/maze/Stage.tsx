import { useState } from 'react'
import { useSize } from '../../ui/useSize'
import type { StageProps } from '../template'
import { Field } from './Field'
import { planField, type Size } from './layout'
import type { Grid } from './maze'

const sizeOf = (value: unknown): Size =>
  value === 'small' || value === 'large' ? value : 'medium'

/**
 * Обирає поле й тримає його одним на все завдання. Нове поле — новий лабіринт:
 * для нового завдання або якщо після повороту телефона старе не вміщається.
 */
export function Stage(props: StageProps) {
  const { questionId, settings, answered, progress } = props
  const [ref, size] = useSize<HTMLDivElement>()
  const [kept, setKept] = useState<{ questionId: string; grid: Grid }>()

  const mine = kept?.questionId === questionId ? kept.grid : undefined
  const layout =
    size &&
    planField(size.width, size.height, sizeOf(settings.size), mine, !!answered)
  if (layout && layout.grid !== mine) setKept({ questionId, grid: layout.grid })

  return (
    <div
      ref={ref}
      className="absolute inset-0 overflow-hidden bg-[#2540cf] text-white dark:bg-[#141a4f]"
    >
      {layout && (
        <Field
          key={`${questionId} ${layout.grid.cols}×${layout.grid.rows}`}
          {...props}
          layout={layout}
        />
      )}
      {layout?.rooms && <Rooms {...layout.rooms} count={progress.correct} />}
    </div>
  )
}

const shownRooms = 5

/** Карта походу: по дверях за кожну пройдену кімнату. */
function Rooms({
  x,
  y,
  width,
  count,
}: {
  x: number
  y: number
  width: number
  count: number
}) {
  if (!count) return
  return (
    <p
      className="absolute flex h-6 items-center justify-center gap-1 text-sm font-semibold"
      style={{ left: x, top: y, width }}
    >
      <span className="sr-only">Пройдено кімнат: {count}</span>
      <span aria-hidden="true" className="flex items-center gap-1">
        {Array.from({ length: Math.min(count, shownRooms) }, (_, i) => (
          <svg key={i} viewBox="0 0 16 20" className="h-5" data-room="">
            <path
              d="M1 19V7a7 6 0 0 1 14 0v12z"
              fill="#ffd23f"
              stroke="#161a3a"
              strokeWidth="1.500"
            />
            <circle cx="11.500" cy="12" r="1.300" fill="#161a3a" />
          </svg>
        ))}
        {count > shownRooms && (
          <span className="ml-1">+{count - shownRooms}</span>
        )}
      </span>
    </p>
  )
}
