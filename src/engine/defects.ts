/** Остання перевірка перед грою: дані могли прийти зі сховища чи файлу. */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const isText = (value: unknown) =>
  typeof value === 'string' && value.trim() !== ''
const unique = (items: unknown[]) => new Set(items).size === items.length

/** Чому цю гру не можна почати. Порожньо — можна. */
export function gameDefects(game: unknown): string[] {
  if (!isRecord(game)) return ['Гру пошкоджено.']
  const { title, questions, settings, templateSettings = {} } = game
  const found: string[] = []
  if (!isText(title)) found.push('У гри немає назви.')
  if (!Array.isArray(questions) || !questions.length || questions.length > 50)
    return [...found, 'У грі має бути від 1 до 50 завдань.']
  if (!unique(questions.map((one) => isRecord(one) && one.id)))
    found.push('Завдання повторюються.')

  questions.forEach((question: unknown, i) => {
    const add = (text: string) => found.push(`Завдання ${i + 1}: ${text}`)
    if (!isRecord(question) || !isText(question.id) || !isText(question.text))
      return add('немає умови.')
    const { options, hint, explanation } = question
    if (
      !Array.isArray(options) ||
      options.length < 2 ||
      options.length > 4 ||
      !options.every(
        (one) => isRecord(one) && isText(one.id) && isText(one.text),
      )
    )
      return add('має бути від 2 до 4 відповідей.')
    const list = options as Record<string, unknown>[]
    if (list.filter(({ correct }) => correct === true).length !== 1)
      add('має бути одна правильна відповідь.')
    if (
      !unique(list.map(({ id }) => id)) ||
      !unique(list.map(({ text }) => (text as string).trim()))
    )
      add('відповіді повторюються.')
    for (const note of [hint, explanation])
      if (note !== undefined && typeof note !== 'string')
        add('підказку або пояснення пошкоджено.')
  })

  if (
    !isRecord(settings) ||
    !['calm', 'normal', 'fast'].includes(settings.speed as string) ||
    !Number.isInteger(settings.lives) ||
    (settings.lives as number) < 1 ||
    (settings.lives as number) > 9 ||
    !['undefined', 'boolean'].includes(typeof settings.endless) ||
    ![settings.hints, settings.explanations, settings.still].every(
      (one) => typeof one === 'boolean',
    ) ||
    !isRecord(templateSettings) ||
    !Object.values(templateSettings).every((one) =>
      ['string', 'number', 'boolean'].includes(typeof one),
    )
  )
    found.push('Правила гри пошкоджено.')
  return found
}
