import { useId, type ComponentProps, type ReactNode } from 'react'

type FieldProps = {
  label: ReactNode
  error?: string
  warning?: string
  multiline?: boolean
  /** Зелена рамка: правильна відповідь. */
  good?: boolean
  onValue: (value: string) => void
} & Omit<ComponentProps<'input'>, 'onChange' | 'className'>

/** Поле з підписом. Помилку чує зчитувач екрана. */
export function Field({
  label,
  error,
  warning,
  multiline,
  good,
  onValue,
  ...props
}: FieldProps) {
  const id = useId()
  const note = error ?? warning
  const shared = {
    ...(props as object),
    id,
    'aria-invalid': !!error,
    'aria-describedby': note ? `${id}-note` : undefined,
    className: `block min-h-12 w-full min-w-0 rounded-[9px] border-[1.5px] bg-card px-3.5 py-2 text-ink ${error ? 'border-bad' : good ? 'border-ok' : 'border-border'}`,
  }
  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className={`mb-1.5 block text-sm font-semibold ${good ? 'text-ok' : ''}`}
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={2}
          onChange={(event) => onValue(event.target.value)}
        />
      ) : (
        <input {...shared} onChange={(event) => onValue(event.target.value)} />
      )}
      {note && (
        <p
          id={`${id}-note`}
          className={`mt-1 text-sm ${error ? 'text-bad' : 'text-dim'}`}
        >
          {!error && 'Зверніть увагу: '}
          {note}
        </p>
      )}
    </div>
  )
}
