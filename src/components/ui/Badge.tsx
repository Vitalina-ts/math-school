import type { ReactNode } from 'react'

const tones = {
  yel: 'bg-yel',
  mint: 'bg-mint',
  pink: 'bg-pink',
  peach: 'bg-peach',
  lav: 'bg-lav',
  line: 'bg-line',
}

type BadgeProps = {
  tone?: keyof typeof tones
  children: ReactNode
}

export function Badge({ tone = 'yel', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex rounded-7 px-2.5 py-0.75 text-badge text-ink ${tones[tone]}`}
    >
      {children}
    </span>
  )
}
