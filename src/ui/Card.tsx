import type { ReactNode } from 'react'

export function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[14px] border border-line bg-card p-4 sm:p-5">
      {children}
    </div>
  )
}
