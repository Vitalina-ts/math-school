import type { ComponentProps } from 'react'

const variants = {
  primary: 'border-blue bg-blue text-white',
  accent: 'border-yel bg-yel text-ink',
  outline: 'border-line bg-white text-ink',
  danger: 'border-redt bg-white text-redt',
  dark: 'border-ink bg-ink text-white',
  soft: 'border-tab bg-tab text-ink',
}

type ButtonProps = Omit<ComponentProps<'button'>, 'className'> & {
  variant?: keyof typeof variants
  loading?: boolean
}

export function Button({
  variant = 'primary',
  loading = false,
  type = 'button',
  onClick,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      // Не disabled: під час завантаження кнопка має зберегти фокус.
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      className={`relative inline-flex min-h-12 cursor-pointer items-center justify-center rounded-10 border-2 px-4.5 py-2.5 text-label font-bold hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100 aria-disabled:cursor-progress ${variants[variant]}`}
    >
      <span className={loading ? 'opacity-0' : undefined}>{children}</span>
      {loading && (
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center"
        >
          <span className="size-5 animate-spin rounded-full border-3 border-current border-t-transparent" />
        </span>
      )}
    </button>
  )
}
