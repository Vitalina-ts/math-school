import { Link } from 'react-router'
import { home } from '../content/home'
import { privacy } from '../content/privacy'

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
        {privacy.title}
      </h1>
      <p className="mt-5 rounded-10 bg-peach px-4 py-3">{privacy.draft}</p>
      {privacy.sections.map(({ title, paragraphs, list }) => (
        <section key={title} className="mt-8">
          <h2 className="font-heading text-h3">{title}</h2>
          <p className="mt-3">{paragraphs[0]}</p>
          {list && (
            <ul className="mt-3 list-disc space-y-2 pl-6">
              {list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {paragraphs.slice(1).map((text) => (
            <p key={text} className="mt-3">
              {text}
            </p>
          ))}
        </section>
      ))}
    </main>
  )
}
