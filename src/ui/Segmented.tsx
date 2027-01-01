import { useId } from 'react'

/** Один із кількох коротких варіантів. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: [T, string][]
  onChange: (value: T) => void
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-[9px] border-[1.5px] border-border">
        {options.map(([key, text]) => (
          <label
            key={key}
            className="relative grid min-h-12 cursor-pointer place-items-center px-1 text-center font-semibold outline-offset-[-4px] outline-link has-checked:bg-blue has-checked:text-white has-checked:outline-white has-focus-visible:outline-3"
          >
            <input
              type="radio"
              name={name}
              checked={key === value}
              onChange={() => onChange(key)}
              className="sr-only top-1/2 left-1/2"
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
