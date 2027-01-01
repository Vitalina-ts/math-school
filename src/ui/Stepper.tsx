import { Button } from './Button'

/** Невелике число кнопками. За межі не виходить. */
export function Stepper({
  label,
  note,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  note: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  const change = (by: number) =>
    onChange(Math.max(min, Math.min(max, value + by)))
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm font-semibold">{label}</p>
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          aria-label={`${label}: менше`}
          aria-disabled={value === min}
          onClick={() => change(-1)}
        >
          −
        </Button>
        <output className="min-w-7 text-center font-heading text-xl font-bold">
          {value}
        </output>
        <Button
          variant="outline"
          aria-label={`${label}: більше`}
          aria-disabled={value === max}
          onClick={() => change(1)}
        >
          +
        </Button>
        <span className="text-sm text-dim">{note}</span>
      </div>
    </div>
  )
}
