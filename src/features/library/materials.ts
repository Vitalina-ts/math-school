export const kindNames = {
  notes: 'Конспект',
  tasks: 'Задачі',
  test: 'Тест',
}
export const levelNames = {
  easy: 'Легка',
  medium: 'Середня',
  hard: 'Складна',
}
export type Kind = keyof typeof kindNames
export type Level = keyof typeof levelNames

export type MaterialFields = {
  title: string
  topic: string
  grade_from: number
  grade_to: number
  level: Level
  kind: Kind
  source: string
}
export type Material = MaterialFields & { id: string; file_name: string }

/** Підказки, доки бібліотека порожня. Нову тему можна просто вписати. */
const firstTopics = ['Алгебра', 'Геометрія', 'Дроби', 'НМТ']

const lower = (text: string) => text.trim().toLocaleLowerCase('uk')
/** Апострофи друкують по-різному: пʼять, п'ять, п’ять. */
const searchable = (text: string) => lower(text).replace(/[ʼ'’`]/g, '')

/** Теми за абеткою. «дроби» й «Дроби» — одна тема. */
export function topicsOf(materials: { topic: string }[], extra = false) {
  const topics = new Map<string, string>()
  for (const topic of [
    ...materials.map((material) => material.topic),
    ...(extra ? firstTopics : []),
  ])
    if (!topics.has(lower(topic))) topics.set(lower(topic), topic)
  return [...topics.values()].sort((a, b) => a.localeCompare(b, 'uk'))
}

/** Якщо така тема вже є, беремо її написання. */
export const sameTopic = (topics: string[], topic: string) =>
  topics.find((known) => lower(known) === lower(topic)) ?? topic.trim()

export type MaterialFilters = {
  q: string
  topic: string
  grade: string
  kind: string
  level: string
}
export const noFilters: MaterialFilters = {
  q: '',
  topic: '',
  grade: '',
  kind: '',
  level: '',
}

/** Адресу могли змінити вручну: усе незрозуміле означає «без фільтра». */
export function readMaterialFilters(params: URLSearchParams) {
  const known = (name: string, names: object) => {
    const value = params.get(name) ?? ''
    return Object.hasOwn(names, value) ? value : ''
  }
  const grade = params.get('grade') ?? ''
  const page = Number(params.get('page'))
  return {
    q: (params.get('q') ?? '').trim(),
    topic: (params.get('topic') ?? '').trim(),
    grade: /^([1-9]|1[0-2])$/.test(grade) ? grade : '',
    kind: known('kind', kindNames),
    level: known('level', levelNames),
    page: Number.isInteger(page) && page > 1 && page < 1e6 ? page : 1,
  }
}

/** Порожні значення в адресу не пишемо. Будь-який фільтр повертає на початок. */
export function changeMaterialFilters(
  search: string,
  change: Partial<Record<keyof MaterialFilters | 'page', string>>,
) {
  const params = new URLSearchParams(search)
  if (!('page' in change)) params.delete('page')
  for (const [name, value] of Object.entries(change)) {
    if (value) params.set(name, value)
    else params.delete(name)
  }
  return params
}

/** Усі фільтри діють разом. Кожне слово пошуку має бути в назві або темі. */
export function findMaterials<T extends MaterialFields>(
  materials: T[],
  { q, topic, grade, kind, level }: MaterialFilters,
) {
  const words = searchable(q).split(/\s+/).filter(Boolean)
  return materials.filter((material) => {
    const text = searchable(`${material.title} ${material.topic}`)
    return (
      words.every((word) => text.includes(word)) &&
      (!topic || lower(material.topic) === lower(topic)) &&
      (!grade ||
        (material.grade_from <= Number(grade) &&
          Number(grade) <= material.grade_to)) &&
      (!kind || material.kind === kind) &&
      (!level || material.level === level)
    )
  })
}

export const gradesText = ({
  grade_from,
  grade_to,
}: Pick<MaterialFields, 'grade_from' | 'grade_to'>) =>
  grade_from === grade_to ? `${grade_from}` : `${grade_from}–${grade_to}`

export type MaterialErrors = Partial<
  Record<keyof MaterialFields | 'file', string>
>

/** Перевіряє форму. fields немає, якщо є помилки. */
export function parseMaterial(value: (name: string) => string) {
  const title = value('title').trim()
  const topic = value('topic').trim()
  const source = value('source').trim()
  const grade_from = Number(value('grade_from'))
  const grade_to = Number(value('grade_to'))
  const kind = value('kind')
  const level = value('level')
  const errors: MaterialErrors = {}
  if (!title) errors.title = 'Введіть назву'
  if (!topic) errors.topic = 'Введіть тему'
  if (!grade_from) errors.grade_from = 'Виберіть клас'
  if (!grade_to) errors.grade_to = 'Виберіть клас'
  else if (grade_from > grade_to)
    errors.grade_to = 'Клас «до» не може бути меншим за клас «від»'
  if (!Object.hasOwn(kindNames, kind)) errors.kind = 'Виберіть тип'
  if (!Object.hasOwn(levelNames, level)) errors.level = 'Виберіть складність'
  if (!source) errors.source = 'Вкажіть автора або джерело'
  const fields: MaterialFields = {
    title,
    topic,
    grade_from,
    grade_to,
    kind: kind as Kind,
    level: level as Level,
    source,
  }
  return { errors, fields: Object.keys(errors).length ? undefined : fields }
}

type AssignedWork = {
  id: string
  assignments: {
    title: string
    created_at: string
    assignment_materials: { materials: Material }[]
  }
}
export type AssignedMaterial = Material & {
  works: { id: string; title: string }[]
}

/** Матеріали з усіх завдань учня: кожен раз, спершу з найновішого завдання. */
export function assignedMaterials(works: AssignedWork[]) {
  const found = new Map<string, AssignedMaterial>()
  const sorted = [...works].sort((a, b) =>
    b.assignments.created_at.localeCompare(a.assignments.created_at),
  )
  for (const { id, assignments } of sorted)
    for (const { materials } of assignments.assignment_materials) {
      const material = found.get(materials.id) ?? { ...materials, works: [] }
      material.works.push({ id, title: assignments.title })
      found.set(materials.id, material)
    }
  return [...found.values()]
}
