import { useId } from 'react'
import type { Template } from '../templates/template'
import { Icon } from '../ui/Icon'

/** Картки ігор. Нова гра зʼявляється тут сама. */
export function TemplatePicker({
  templates,
  value,
  problems,
  onChange,
}: {
  templates: Template[]
  value: string
  /** Чого грі бракує в цьому наборі. */
  problems?: Record<string, string | undefined>
  onChange: (id: string) => void
}) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Гра</legend>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map(({ id, name: title, rule, Cover }) => (
          <label
            key={id}
            className="relative grid cursor-pointer grid-cols-[7.25rem_minmax(0,1fr)] content-start items-start gap-3.5 rounded-[14px] border border-line bg-card p-3 outline-offset-3 outline-link has-checked:border-link has-checked:ring-2 has-checked:ring-link has-focus-visible:outline-3 sm:grid-cols-1 sm:p-4"
          >
            <input
              type="radio"
              name={name}
              checked={id === value}
              onChange={() => onChange(id)}
              className="sr-only top-1/2 left-1/2"
            />
            <Cover />
            {id === value && (
              <span className="absolute top-5 left-5 grid size-8 place-items-center rounded-full border-2 border-white bg-blue text-white sm:right-6 sm:left-auto">
                <Icon name="check" />
              </span>
            )}
            <span>
              <span className="block font-heading text-lg font-bold">
                {title}
              </span>
              <span className="mt-1 block text-dim">{rule}</span>
              {problems?.[id] && (
                <span className="mt-1 block text-bad">{problems[id]}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
