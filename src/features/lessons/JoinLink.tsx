const variants = {
  primary: 'border-blue bg-blue text-white',
  accent: 'border-yel bg-yel text-ink',
}

type Props = { url: string; variant?: keyof typeof variants }

export function JoinLink({ url, variant = 'primary' }: Props) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-12 items-center justify-center rounded-10 border-2 px-4.5 py-2.5 text-label font-bold hover:brightness-95 ${variants[variant]}`}
    >
      Приєднатися
      <span className="sr-only"> (відкриється нова вкладка)</span>
    </a>
  )
}
