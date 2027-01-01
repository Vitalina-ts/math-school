import type { ReactNode } from 'react'
import { PageShell } from '../ui/PageShell'

/** Сторінка з одним повідомленням і дією. */
export function Message({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <PageShell narrow>
      <title>{`${title} · Math Studio`}</title>
      <h1 className="text-2xl">{title}</h1>
      <div className="mt-3 grid justify-items-start gap-5">{children}</div>
    </PageShell>
  )
}
