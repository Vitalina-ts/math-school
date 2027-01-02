import type { ReactNode } from 'react'

export function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-14 border-2 border-line bg-white p-6 ${className}`}
    >
      {children}
    </div>
  )
}
