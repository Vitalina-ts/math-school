import { studentColors } from './studentColors'

type Props = {
  value: string
  /** Збережений колір: якщо його немає серед наших, він теж є у списку. */
  saved: string | null
  onChange: (value: string) => void
}

/** Колір учня або групи в календарі. */
export function ColorPicker({ value, saved, onChange }: Props) {
  const colors = [
    { value: '', label: 'Без кольору', className: 'bg-white' },
    ...studentColors,
  ]
  if (saved && !colors.some((color) => color.value === saved)) {
    colors.push({ value: saved, label: 'Теперішній', className: '' })
  }
  return (
    <fieldset>
      <legend className="text-label font-medium">Колір у календарі</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {colors.map((color) => (
          <label
            key={color.value}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-10 border-2 border-line px-3 text-label has-checked:border-blue has-checked:bg-tab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
          >
            <input
              type="radio"
              className="sr-only"
              name="color"
              value={color.value}
              checked={value === color.value}
              onChange={() => onChange(color.value)}
            />
            <span
              aria-hidden="true"
              className={`size-5 rounded-7 border-2 border-bline ${color.className}`}
              style={
                color.className ? undefined : { backgroundColor: color.value }
              }
            />
            {color.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
