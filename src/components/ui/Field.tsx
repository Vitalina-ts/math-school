import { useId, type ComponentProps, type ReactNode } from 'react'
import chevronDown from '../../assets/icons/chevron-down.svg'

type FieldProps = {
  label: string
  hint?: string
  error?: string
}

type ControlProps<T extends 'input' | 'textarea' | 'select'> = FieldProps &
  Omit<ComponentProps<T>, 'className' | 'aria-invalid' | 'aria-describedby'>

const controlClass =
  'w-full rounded-10 border-2 border-bline bg-white px-3.5 py-2.75 text-label text-ink placeholder:text-dim disabled:cursor-not-allowed disabled:bg-paper disabled:text-dim aria-invalid:border-redt'

/** Звʼязує поле з підказкою та помилкою для програм зчитування з екрана. */
function useField(
  id: string | undefined,
  { hint, error }: Omit<FieldProps, 'label'>,
) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const hintId = `${fieldId}-hint`
  const errorId = `${fieldId}-error`

  return {
    hintId,
    errorId,
    control: {
      id: fieldId,
      'aria-invalid': error ? true : undefined,
      'aria-describedby':
        [hint && hintId, error && errorId].filter(Boolean).join(' ') ||
        undefined,
    },
  }
}

type MessagesProps = Omit<FieldProps, 'label'> & {
  hintId: string
  errorId: string
}

function Messages({ hint, error, hintId, errorId }: MessagesProps) {
  return (
    <>
      {hint && (
        <p id={hintId} className="text-label text-dim">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-label font-medium text-redt">
          {error}
        </p>
      )}
    </>
  )
}

type FieldLayoutProps = FieldProps & {
  field: ReturnType<typeof useField>
  children: ReactNode
}

function FieldLayout({
  label,
  hint,
  error,
  field,
  children,
}: FieldLayoutProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={field.control.id}
        className="self-start text-label font-medium"
      >
        {label}
      </label>
      {children}
      <Messages
        hint={hint}
        error={error}
        hintId={field.hintId}
        errorId={field.errorId}
      />
    </div>
  )
}

export function TextField({
  label,
  hint,
  error,
  id,
  ...props
}: ControlProps<'input'>) {
  const field = useField(id, { hint, error })

  return (
    <FieldLayout label={label} hint={hint} error={error} field={field}>
      <input
        {...props}
        {...field.control}
        className={`min-h-12 ${controlClass}`}
      />
    </FieldLayout>
  )
}

export function TextArea({
  label,
  hint,
  error,
  id,
  ...props
}: ControlProps<'textarea'>) {
  const field = useField(id, { hint, error })

  return (
    <FieldLayout label={label} hint={hint} error={error} field={field}>
      <textarea
        {...props}
        {...field.control}
        className={`min-h-24 ${controlClass}`}
      />
    </FieldLayout>
  )
}

export function Select({
  label,
  hint,
  error,
  id,
  ...props
}: ControlProps<'select'>) {
  const field = useField(id, { hint, error })

  return (
    <FieldLayout label={label} hint={hint} error={error} field={field}>
      <div className="relative">
        <select
          {...props}
          {...field.control}
          className={`block min-h-12 appearance-none pr-10 ${controlClass}`}
        />
        <img
          src={chevronDown}
          alt=""
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2"
        />
      </div>
    </FieldLayout>
  )
}

export function Checkbox({
  label,
  hint,
  error,
  id,
  ...props
}: Omit<ControlProps<'input'>, 'type'>) {
  const field = useField(id, { hint, error })

  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 self-start text-label has-disabled:cursor-not-allowed has-disabled:text-dim">
        <span className="relative grid size-6 shrink-0 place-items-center">
          <input
            {...props}
            {...field.control}
            type="checkbox"
            className="peer size-6 cursor-[inherit] appearance-none rounded-7 border-2 border-bline bg-white checked:border-blue checked:bg-blue disabled:bg-paper checked:disabled:border-bline checked:disabled:bg-bline aria-invalid:border-redt"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute inset-0 hidden fill-none stroke-white stroke-3 peer-checked:block"
          >
            <path
              d="m6.5 12.5 3.5 3.5 7.5-8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        {label}
      </label>
      <Messages
        hint={hint}
        error={error}
        hintId={field.hintId}
        errorId={field.errorId}
      />
    </div>
  )
}
