import { Link } from 'react-router'
import { home } from '../content/home'

export function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10 md:py-16">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        ← {home.schoolName}
      </Link>
      <h1 className="mt-5 font-heading text-h3 min-[26rem]:text-h2 sm:text-h1">
        {home.privacy.title}
      </h1>
      <p className="mt-5">{home.privacy.text}</p>
    </main>
  )
}
