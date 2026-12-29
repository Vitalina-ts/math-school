import { home } from '../../content/home.ts'

/** Тексти й фото головної, які змінює адміністратор. HTML тут немає: лише текст. */
export type Photo = {
  /** Назва файлу у сховищі site. null — фото не вибрано. */
  path: string | null
  /** Опис для тих, хто фото не бачить. */
  alt: string
}
export type Teacher = { name: string; about: string; photo: Photo }

export type SiteContent = {
  hero: { title: string; text: string; button: string; note: string }
  benefits: {
    title: string
    /** Без вибраного фото показуємо src/assets/images/lesson.webp. */
    photo: Photo
    items: { title: string; text: string }[]
  }
  subjects: { title: string; items: { symbol: string; title: string }[] }
  teachers: { title: string; items: Teacher[] }
  prices: {
    title: string
    items: { title: string; price: string; text: string }[]
  }
  contacts: { title: string; phone: string; telegram: string; email: string }
}
export type PartId = keyof SiteContent

export type TextField = {
  key: string
  label: string
  max: number
  optional?: boolean
  /** Кілька рядків. */
  long?: boolean
  hint?: string
}

type Part = {
  id: PartId
  title: string
  fields: TextField[]
  hasPhoto?: boolean
  list?: {
    /** «Викладач 2». */
    item: string
    add: string
    remove: string
    min: number
    max: number
    fields: TextField[]
    hasPhoto?: boolean
  }
}

const sectionTitle: TextField = { key: 'title', label: 'Заголовок', max: 80 }

/** Опис редактора: за ним будуємо форму, перевіряємо й читаємо збережене. */
export const parts: Part[] = [
  {
    id: 'hero',
    title: 'Перший екран',
    fields: [
      { key: 'title', label: 'Заголовок', max: 80 },
      { key: 'text', label: 'Текст', max: 300, long: true },
      { key: 'button', label: 'Напис на кнопці', max: 30 },
      { key: 'note', label: 'Поруч із кнопкою', max: 100, optional: true },
    ],
  },
  {
    id: 'benefits',
    title: 'Переваги',
    fields: [sectionTitle],
    hasPhoto: true,
    list: {
      item: 'Перевага',
      add: 'Додати перевагу',
      remove: 'Прибрати перевагу',
      min: 1,
      max: 5,
      fields: [
        { key: 'title', label: 'Назва', max: 60 },
        { key: 'text', label: 'Текст', max: 200, long: true, optional: true },
      ],
    },
  },
  {
    id: 'subjects',
    title: 'Напрями',
    fields: [sectionTitle],
    list: {
      item: 'Напрям',
      add: '',
      remove: '',
      // У кожної картки свій колір, тому їх завжди пʼять.
      min: 5,
      max: 5,
      fields: [
        { key: 'title', label: 'Назва', max: 40 },
        { key: 'symbol', label: 'Формула на картці', max: 8 },
      ],
    },
  },
  {
    id: 'teachers',
    title: 'Викладачі',
    fields: [sectionTitle],
    list: {
      item: 'Викладач',
      add: 'Додати викладача',
      remove: 'Прибрати викладача',
      min: 0,
      max: 12,
      hasPhoto: true,
      fields: [
        { key: 'name', label: 'Імʼя', max: 60 },
        { key: 'about', label: 'Коротко про досвід', max: 300, long: true },
      ],
    },
  },
  {
    id: 'prices',
    title: 'Ціни',
    fields: [sectionTitle],
    list: {
      item: 'Ціна',
      add: 'Додати ціну',
      remove: 'Прибрати ціну',
      min: 1,
      max: 6,
      fields: [
        { key: 'title', label: 'Назва', max: 60 },
        { key: 'price', label: 'Ціна', max: 30, hint: 'Наприклад: 350 грн' },
        { key: 'text', label: 'Пояснення', max: 200, optional: true },
      ],
    },
  },
  {
    id: 'contacts',
    title: 'Контакти',
    fields: [
      sectionTitle,
      {
        key: 'phone',
        label: 'Телефон',
        max: 30,
        optional: true,
        hint: 'Разом із кодом країни: +380',
      },
      {
        key: 'telegram',
        label: 'Telegram',
        max: 40,
        optional: true,
        hint: 'Нік школи, наприклад @nick',
      },
      { key: 'email', label: 'Пошта', max: 100, optional: true },
    ],
  },
]

const noPhoto: Photo = { path: null, alt: '' }
const missing = '[текст від школи]'
const known = (text: string) => (text === missing ? '' : text)

/**
 * З чого починається редактор, доки нічого не збережено. Вигадані контакти
 * й позначки [текст від школи] не переносимо: на сайт потрапляє лише справжнє.
 */
export const startSite: SiteContent = {
  hero: { ...home.hero },
  benefits: {
    title: home.benefits.title,
    photo: { path: null, alt: home.benefits.photoAlt },
    items: home.benefits.items.map(({ title, text }) => ({
      title,
      text: known(text),
    })),
  },
  subjects: home.subjects,
  teachers: { title: 'Викладачі', items: [] },
  prices: home.prices,
  contacts: {
    title: home.contacts.title,
    phone: '',
    telegram: '',
    email: '',
  },
}

/** Тексти з коду такими, як вони є: коли опублікованих немає або база мовчить. */
export const homeSite: SiteContent = {
  ...startSite,
  benefits: { ...startSite.benefits, items: home.benefits.items },
}

export function emptyItem(id: PartId): Record<string, unknown> {
  const list = parts.find((part) => part.id === id)?.list
  return {
    ...Object.fromEntries((list?.fields ?? []).map(({ key }) => [key, ''])),
    ...(list?.hasPhoto && { photo: noPhoto }),
  }
}

/* ───────────── Читання збереженого ───────────── */

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readFields(
  value: unknown,
  fields: TextField[],
  hasPhoto: boolean | undefined,
) {
  if (!isObject(value)) return null
  const result: Record<string, unknown> = {}
  for (const { key } of fields) {
    if (typeof value[key] !== 'string') return null
    result[key] = value[key]
  }
  if (hasPhoto) {
    const { photo } = value
    if (!isObject(photo) || typeof photo.alt !== 'string') return null
    if (photo.path !== null && typeof photo.path !== 'string') return null
    result.photo = { path: photo.path, alt: photo.alt }
  }
  return result
}

/** null — збережене не схоже на тексти сайту, показувати його не можна. */
export function readSite(value: unknown): SiteContent | null {
  if (!isObject(value)) return null
  const result: Record<string, unknown> = {}
  for (const { id, fields, hasPhoto, list } of parts) {
    const part = readFields(value[id], fields, hasPhoto)
    if (!part) return null
    if (list) {
      const items = (value[id] as Record<string, unknown>).items
      if (!Array.isArray(items)) return null
      const found = items.map((item) =>
        readFields(item, list.fields, list.hasPhoto),
      )
      if (found.includes(null)) return null
      part.items = found
    }
    result[id] = part
  }
  return result as SiteContent
}

export const isSameSite = (a: SiteContent, b: SiteContent) =>
  JSON.stringify(readSite(a)) === JSON.stringify(readSite(b))

export const photoPaths = ({ benefits, teachers }: SiteContent) =>
  [benefits.photo, ...teachers.items.map(({ photo }) => photo)].flatMap(
    ({ path }) => path ?? [],
  )

/* ───────────── Перевірка перед публікацією ───────────── */

const checks: Record<string, (text: string) => string | undefined> = {
  phone: (text) =>
    /^\+?[\d\s()-]+$/.test(text) && /^\d{10,13}$/.test(text.replace(/\D/g, ''))
      ? undefined
      : 'Перевірте номер, наприклад +380 і ще 9 цифр',
  telegram: (text) =>
    /^@?[a-z]\w{4,31}$/i.test(text)
      ? undefined
      : 'Вкажіть нік латинськими літерами, наприклад @nick',
  email: (text) =>
    /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(text)
      ? undefined
      : 'Перевірте пошту, наприклад school@example.com',
}

/** Помилки за адресою поля: «prices.1.price». Порядок — як на сторінці. */
export type SiteErrors = Record<string, string>

export function findErrors(content: SiteContent): SiteErrors {
  const errors: SiteErrors = {}
  function checkFields(
    value: Record<string, unknown>,
    fields: TextField[],
    at: string,
  ) {
    for (const { key, optional } of fields) {
      const text = String(value[key]).trim()
      const problem = text
        ? checks[key]?.(text)
        : optional
          ? undefined
          : 'Заповніть це поле'
      if (problem) errors[`${at}.${key}`] = problem
    }
    const photo = value.photo as Photo | undefined
    if (photo?.path && !photo.alt.trim())
      errors[`${at}.photo`] = 'Опишіть, що на фото'
  }
  for (const { id, fields, list } of parts) {
    checkFields(content[id], fields, id)
    if (!list) continue
    const { items } = content[id] as { items: Record<string, unknown>[] }
    items.forEach((item, index) =>
      checkFields(item, list.fields, `${id}.${index}`),
    )
  }
  return errors
}

/** Прибирає зайві пробіли на краях усіх текстів. */
export function trimSite(content: SiteContent): SiteContent {
  const trim = (value: unknown): unknown =>
    typeof value === 'string'
      ? value.trim()
      : Array.isArray(value)
        ? value.map(trim)
        : isObject(value)
          ? Object.fromEntries(
              Object.entries(value).map(([key, inner]) => [key, trim(inner)]),
            )
          : value
  return trim(content) as SiteContent
}

/* ───────────── Контакти ───────────── */

export type Contact = { title: string; text: string; href?: string }

/** Посилання лише для правильних контактів, порожніх на сайті немає. */
export function contactList(contacts: SiteContent['contacts']): Contact[] {
  const link = {
    phone: (text: string) =>
      `tel:${text.trim().startsWith('+') ? '+' : ''}${text.replace(/\D/g, '')}`,
    telegram: (text: string) => `https://t.me/${text.replace('@', '')}`,
    email: (text: string) => `mailto:${text}`,
  }
  const titles = { phone: 'Телефон', telegram: 'Telegram', email: 'Пошта' }
  return (['phone', 'telegram', 'email'] as const).flatMap((key) => {
    const text = contacts[key].trim()
    if (!text) return []
    const href = checks[key](text) ? undefined : link[key](text)
    return { title: titles[key], text, href }
  })
}
