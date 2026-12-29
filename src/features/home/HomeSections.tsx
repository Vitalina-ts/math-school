import type { ReactNode } from 'react'
import lessonPhoto from '../../assets/images/lesson.webp'
import { MathIllustration } from '../../components/MathIllustration'
import { home, type HomeSectionId } from '../../content/home'
import type { Contact, PartId, SiteContent } from '../site/site'

/** Адреса фото для показу. undefined — посилання ще немає. */
type PhotoUrl = (path: string) => string | undefined
type SectionId = HomeSectionId | 'vykladachi'

/** Яка частина редактора змінює цю секцію. */
const partOf: Partial<Record<SectionId, PartId>> = {
  napryamy: 'subjects',
  vykladachi: 'teachers',
  tsiny: 'prices',
  kontakty: 'contacts',
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')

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
  id: SectionId
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      data-part={partOf[id]}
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

function Hero({ hero }: { hero: SiteContent['hero'] }) {
  return (
    <section data-part="hero" className="bg-blue text-white">
      <div
        className={`${container} grid items-center gap-y-8 pt-10 lg:grid-cols-[586fr_614fr] lg:pt-0`}
      >
        <div>
          <h1 className="font-heading text-h2 sm:text-h1">{hero.title}</h1>
          <p className="mt-5 max-w-[27rem] text-lead">{hero.text}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-3.5 gap-y-3">
            <a
              href="#zapys"
              className="flex min-h-14 items-center rounded-10 bg-yel px-6.5 font-bold text-ink outline-white hover:brightness-95"
            >
              {hero.button}
            </a>
            {hero.note && <p>{hero.note}</p>}
          </div>
        </div>
        <div className="mx-auto w-full max-w-lg self-end lg:max-w-none">
          <MathIllustration />
        </div>
      </div>
    </section>
  )
}

function Benefits({
  benefits,
  photoUrl,
}: {
  benefits: SiteContent['benefits']
  photoUrl: PhotoUrl
}) {
  const { path, alt } = benefits.photo
  return (
    <section data-part="benefits" className="py-12 md:py-16">
      <div
        className={`${container} grid items-center gap-8 md:grid-cols-2 md:gap-10`}
      >
        <img
          // Доки посилання на фото немає, місце під нього лишається.
          src={path ? photoUrl(path) : lessonPhoto}
          alt={alt}
          width={1160}
          height={870}
          className="aspect-4/3 w-full rounded-14 bg-photo object-cover"
        />
        <div>
          <h2 className="font-heading text-h2">{benefits.title}</h2>
          <ul className="mt-6 space-y-6">
            {benefits.items.map(({ title, text }, index) => (
              <li key={index}>
                <h3 className="text-h3">{title}</h3>
                {text && <p className="mt-1 whitespace-pre-line">{text}</p>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function Subjects({ subjects }: { subjects: SiteContent['subjects'] }) {
  return (
    <Section
      id="napryamy"
      title={subjects.title}
      className="bg-paper bg-squares"
    >
      <ul className="grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {subjects.items.map(({ symbol, title }, index) => (
          <li
            key={index}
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

/** Доки викладачів не додали, секції на сайті немає. */
function Teachers({
  teachers,
  photoUrl,
}: {
  teachers: SiteContent['teachers']
  photoUrl: PhotoUrl
}) {
  if (!teachers.items.length) return null
  return (
    <Section id="vykladachi" title={teachers.title}>
      <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {teachers.items.map(({ name, about, photo }, index) => (
          <li key={index}>
            {photo.path ? (
              <img
                src={photoUrl(photo.path)}
                alt={photo.alt}
                width={800}
                height={800}
                loading="lazy"
                className="aspect-square w-full rounded-14 bg-photo object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="grid aspect-square w-full place-items-center rounded-14 bg-photo font-heading text-h1"
              >
                {initials(name)}
              </span>
            )}
            <h3 className="mt-4 text-h3">{name}</h3>
            <p className="mt-1 whitespace-pre-line wrap-break-word">{about}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Prices({ prices }: { prices: SiteContent['prices'] }) {
  return (
    <Section id="tsiny" title={prices.title} className="bg-ink text-white">
      <ul
        className={`grid gap-8 md:grid-cols-2 ${prices.items.length > 2 ? 'lg:grid-cols-3' : ''}`}
      >
        {prices.items.map(({ title, price, text }, index) => (
          <li key={index} className="border-t-3 border-yel pt-5">
            <h3 className="text-h3">{title}</h3>
            <p className="mt-2 font-heading text-h2">{price}</p>
            {text && <p className="mt-2">{text}</p>}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function SignUp({ form }: { form: ReactNode }) {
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
        {form}
      </div>
    </section>
  )
}

/** Порожніх контактів немає, а без жодного немає й секції. */
function Contacts({ title, contacts }: { title: string; contacts: Contact[] }) {
  if (!contacts.length) return null
  return (
    <Section id="kontakty" title={title}>
      <dl className="grid gap-6 md:grid-cols-3">
        {contacts.map(({ title, text, href }) => (
          <div key={title}>
            <dt className="text-h3">{title}</dt>
            <dd className="mt-1 wrap-anywhere">
              {href ? (
                <a
                  href={href}
                  className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
                >
                  {text}
                </a>
              ) : (
                text
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

/** Головна без меню: її показує і сайт, і перегляд у редакторі. */
export function HomeSections({
  site,
  contacts,
  photoUrl,
  form,
}: {
  site: SiteContent
  contacts: Contact[]
  photoUrl: PhotoUrl
  form: ReactNode
}) {
  return (
    <>
      <Hero hero={site.hero} />
      <Benefits benefits={site.benefits} photoUrl={photoUrl} />
      <Subjects subjects={site.subjects} />
      <Teachers teachers={site.teachers} photoUrl={photoUrl} />
      <Prices prices={site.prices} />
      <SignUp form={form} />
      <Contacts title={site.contacts.title} contacts={contacts} />
    </>
  )
}
