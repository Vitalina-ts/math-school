import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { MathIllustration } from '../../components/MathIllustration'

/** Спільний вигляд сторінок входу й пароля. На телефоні — без малюнка. */
export function AuthLayout({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[31fr_33fr]">
      <main className="flex min-h-dvh flex-col px-4 py-8 sm:px-8">
        <div className="mx-auto flex w-full max-w-110 flex-1 flex-col">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center self-start font-heading text-h3"
          >
            Math School
          </Link>
          <div className="my-auto py-8">
            <h1 className="mb-6 font-heading text-h2">{title}</h1>
            {children}
          </div>
        </div>
      </main>
      <div className="hidden bg-blue lg:sticky lg:top-0 lg:flex lg:h-dvh lg:items-end lg:overflow-hidden">
        <MathIllustration />
      </div>
    </div>
  )
}
