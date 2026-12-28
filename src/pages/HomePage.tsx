import { useEffect, type ReactNode } from 'react'
import lessonPhoto from '../assets/images/lesson.webp'
import { MathIllustration } from '../components/MathIllustration'
import { home, type HomeSectionId } from '../content/home'
import { HomeHeader } from '../features/home/HomeHeader'
import { LeadForm } from '../features/leads/LeadForm'

const container = 'mx-auto max-w-7xl px-4 md:px-10'

const subjectColors = [
  'bg-yel',
  'bg-blue text-white',
  'bg-white',
  'bg-red text-white',
  'bg-lav',
]

function Section({
  id,
  title,
  className = '',
  children,
}: {
  id: HomeSectionId
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`py-12 md:py-16 ${className}`}
    >
      <div className={container}>
        <h2 id={`${id}-title`} className="mb-6 font-heading text-h2">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

function Hero() {
  return (
    <section className="bg-blue text-white">
      <div
        className={`${container} grid items-center gap-y-8 pt-10 lg:grid-cols-[586fr_614fr] lg:pt-0`}
      >
        <div>
          <h1 className="font-heading text-h2 sm:text-h1">{home.hero.title}</h1>
          <p className="mt-5 max-w-[27rem] text-lead">{home.hero.text}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3.5 gap-y-3">
            <a
              href="#zapys"
              className="flex min-h-14 items-center rounded-10 bg-yel px-6.5 font-bold text-ink outline-white hover:brightness-95"
            >
              {home.hero.button}
            </a>
            <p>{home.hero.note}</p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-lg self-end lg:max-w-none">
          <MathIllustration />
        </div>
      </div>
    </section>
  )
}

function Benefits() {
  return (
    <section className="py-12 md:py-16">
      <div
        className={`${container} grid items-center gap-8 md:grid-cols-2 md:gap-10`}
      >
        <img
          src={lessonPhoto}
          alt={home.benefits.photoAlt}
          width={1160}
          height={870}
          className="aspect-4/3 w-full rounded-14 bg-photo object-cover"
        />
        <div>
          <h2 className="font-heading text-h2">{home.benefits.title}</h2>
          <ul className="mt-6 space-y-6">
            {home.benefits.items.map(({ title, text }) => (
              <li key={title}>
                <h3 className="text-h3">{title}</h3>
                <p className="mt-1">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Subjects() {
  return (
    <Section
      id="napryamy"
      title={home.subjects.title}
      className="bg-paper bg-squares"
    >
      <ul className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {home.subjects.items.map(({ symbol, title }, index) => (
          <li
            key={title}
            className={`flex min-h-41 flex-col justify-between gap-6 rounded-14 p-5.5 ${subjectColors[index % subjectColors.length]}`}
          >
            <p
              aria-hidden="true"
              className="font-heading text-symbol whitespace-nowrap"
            >
              {symbol}
            </p>
            <h3 className="text-h3 leading-tight">{title}</h3>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Prices() {
  return (
    <Section id="tsiny" title={home.prices.title} className="bg-ink text-white">
      <ul className="grid gap-8 md:grid-cols-2">
        {home.prices.items.map(({ title, price, text }) => (
          <li key={title} className="border-t-3 border-yel pt-5">
            <h3 className="text-h3">{title}</h3>
            <p className="mt-2 font-heading text-h2">{price}</p>
            <p className="mt-2">{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function SignUp() {
  return (
    <section
      id="zapys"
      aria-labelledby="zapys-title"
      className="bg-yel py-12 md:py-16"
    >
      <div
        className={`${container} grid gap-8 lg:grid-cols-[1fr_670px] lg:gap-10`}
      >
        <div>
          <h2 id="zapys-title" className="font-heading text-h2">
            {home.signUp.title}
          </h2>
          <p className="mt-4 max-w-md">{home.signUp.text}</p>
        </div>
        <LeadForm />
      </div>
    </section>
  )
}

/** Без посилань, доки контакти вигадані: щоб ніхто не написав стороннім. */
function Contacts() {
  return (
    <Section id="kontakty" title={home.contacts.title}>
      <dl className="grid gap-6 md:grid-cols-3">
        {home.contacts.items.map(({ title, text }) => (
          <div key={title}>
            <dt className="text-h3">{title}</dt>
            <dd className="mt-1 break-words">{text}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

export function HomePage() {
  // Сторінка зʼявляється після завантаження скрипта, тому за прямим
  // посиланням на секцію браузер сам її ще не знаходить.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  return (
    <>
      <HomeHeader />
      <main>
        <Hero />
        <Benefits />
        <Subjects />
        <Prices />
        <SignUp />
        <Contacts />
      </main>
    </>
  )
}
