const variants = {
  primary: 'border-blue bg-blue text-white',
  outline: 'border-border bg-card text-ink',
  accent: 'border-yel bg-yel text-navy',
  danger: 'border-bad bg-card text-bad',
  /** Для темної смуги гри. */
  dark: 'border-navy-soft bg-navy-soft text-white',
}

export type ButtonVariant = keyof typeof variants

/** Вигляд кнопки. Окремо, бо таке саме посилання — не кнопка. */
export const buttonClass = (variant: ButtonVariant = 'primary') =>
  `inline-flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-[9px] border-[1.5px] px-4 py-2 text-[0.9375rem] font-semibold hover:brightness-95 aria-disabled:cursor-default aria-disabled:opacity-50 ${variants[variant]}`
