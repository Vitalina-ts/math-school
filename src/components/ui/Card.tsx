import type { ReactNode } from 'react'

export function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-14 border-2 border-line bg-white p-6">
      {children}
    </div>
  )
}
