import { hasMath, visibleLength } from '../math/parseMath.ts'
import { limits, type GameWithSet, type QuestionSet } from './model.ts'

/** Місце під відповідь, яке шаблон гарантує на певному екрані. */
export type AnswerBox = { width: number; height: number; font: number }

/** Що конструктор знає про шаблон. Сам шаблон про конструктор не знає. */
export type TemplateInfo = {
  id: string
  name: string
  limits: {
    minQuestions: number
    answers: AnswerBox[]
    short?: { below: number; message: string }
  }
}

/** Перевірки, яким потрібен KaTeX або справжні розміри літер. */
export type Tools = {
  formulaOk: (text: string) => boolean
  fits: (text: string, box: AnswerBox) => boolean
}

export type Field =
  | 'title'
  | 'text'
  | 'correct'
  | 'wrong0'
  | 'wrong1'
  | 'wrong2'
  | 'hint'
  | 'explanation'

export type Problem = {
  /** error — гру не можна переглянути й запустити. */
  level: 'error' | 'warning'
  message: string
  questionId?: string
  field?: Field
  /** Просто ще не заповнено: у новому полі це не помилка людини. */
  empty?: true
}

/** Те саме число чи вираз, записані трохи інакше. 2/4 і 1/2 — різні. */
const same = (text: string) =>
  text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[-–−]/g, '−')
    .replace(/(\d)\.(?=\d)/g, '$1,')

function openBracket(text: string) {
  const pairs: Record<string, string> = { ')': '(', '}': '{' }
  const open: string[] = []
  for (const sign of text.replace(/\$[^$]+\$/g, '')) {
    if ('({'.includes(sign)) open.push(sign)
    else if (sign in pairs && open.at(-1) === pairs[sign]) open.pop()
  }
  return open.length > 0
}

export function setProblems(set: QuestionSet, tools: Tools): Problem[] {
  const found: Problem[] = []
  const { questions } = set
  if (!questions.length)
    found.push({ level: 'error', message: 'Додайте хоча б одне завдання.' })
  if (questions.length > limits.questions)
    found.push({
      level: 'error',
      message: `У наборі може бути до ${limits.questions} завдань.`,
    })

  questions.forEach((question, index) => {
    const add = (
      field: Field,
      message: string,
      level: Problem['level'] = 'error',
      empty?: true,
    ) => found.push({ level, message, questionId: question.id, field, empty })
    const { text, correct, wrong, hint, explanation } = question

    if (!text.trim()) add('text', 'Введіть завдання.', 'error', true)
    if (!correct.trim())
      add('correct', 'Введіть правильну відповідь.', 'error', true)
    if (!wrong.some((value) => value.trim()))
      add('wrong0', 'Потрібен хоча б один.', 'error', true)

    const seen: string[] = []
    wrong.forEach((value, i) => {
      const plain = same(value)
      if (!plain) return
      const field = `wrong${i}` as Field
      if (plain === same(correct)) add(field, 'Збігається з правильною.')
      else if (seen.includes(plain)) add(field, 'Такий варіант уже є.')
      seen.push(plain)
    })

    const fields: [Field, string, number][] = [
      ['text', text, limits.text],
      ['correct', correct, limits.answer],
      ...wrong.map((value, i): [Field, string, number] => [
        `wrong${i}` as Field,
        value,
        limits.answer,
      ]),
      ['hint', hint, limits.note],
      ['explanation', explanation, limits.note],
    ]
    for (const [field, value, max] of fields) {
      if (value.trim().length > max)
        add(field, `Задовго: можна до ${max} знаків.`)
      else if (hasMath(value) && !tools.formulaOk(value))
        add(field, 'Формулу не вдалося показати. Перевірте запис.')
      else if (openBracket(value))
        add(field, 'Здається, дужку не закрито.', 'warning')
    }

    const twin = questions.findIndex(
      (other) => text.trim() && same(other.text) === same(text),
    )
    if (twin >= 0 && twin < index)
      add('text', `Таке завдання вже є: № ${twin + 1}.`, 'warning')

    const others = wrong.filter((value) => value.trim()).map(visibleLength)
    if (
      correct.trim() &&
      others.length &&
      visibleLength(correct) >= Math.max(...others) * 2 + 4
    )
      add(
        'correct',
        'Помітно довша за решту: учень може впізнати її за довжиною.',
        'warning',
      )
  })
  return found
}

/** Чого саме цьому шаблонові бракує в наборі. */
export function templateProblems(
  { questions }: QuestionSet,
  { name, limits: { minQuestions, answers, short } }: TemplateInfo,
  tools: Tools,
): Problem[] {
  const found: Problem[] = []
  if (questions.length < minQuestions)
    found.push({
      level: 'error',
      message: `Для гри «${name}» потрібно завдань: ${minQuestions}, є ${questions.length}.`,
    })
  else if (short && questions.length < short.below)
    found.push({ level: 'warning', message: short.message })
  for (const { id, correct, wrong } of questions)
    [correct, ...wrong].forEach((value, i) => {
      if (
        value.trim() &&
        !answers.every((box) => tools.fits(value.trim(), box))
      )
        found.push({
          level: 'error',
          message: `Не вміщається у грі «${name}». Скоротіть.`,
          questionId: id,
          field: i ? (`wrong${i - 1}` as Field) : 'correct',
        })
    })
  return found
}

export function gameProblems(
  { game, set }: GameWithSet,
  templates: TemplateInfo[],
  tools: Tools,
): Problem[] {
  const template = templates.find(({ id }) => id === game.template)
  const { hints } = game.settings
  const { questions } = set
  return [
    ...titleProblems(game.title, 'Введіть назву гри.'),
    ...(template
      ? templateProblems(set, template, tools)
      : [{ level: 'error' as const, message: 'Оберіть гру.' }]),
    ...setProblems(set, tools),
    ...(!hints && questions.some(({ hint }) => hint.trim())
      ? [
          {
            level: 'warning' as const,
            message: 'Підказки написано, але вимкнено в правилах.',
          },
        ]
      : []),
  ]
}

export function titleProblems(title: string, message: string): Problem[] {
  if (!title.trim())
    return [{ level: 'error', message, field: 'title', empty: true }]
  return title.trim().length > limits.title
    ? [
        {
          level: 'error',
          message: `Задовго: можна до ${limits.title} знаків.`,
          field: 'title',
        },
      ]
    : []
}

export const errorsOnly = (problems: Problem[]) =>
  problems.filter(({ level }) => level === 'error')

/** «Завдання 4: введіть правильну відповідь.» */
export function describe(problem: Problem, { questions }: QuestionSet) {
  const index = questions.findIndex(({ id }) => id === problem.questionId)
  if (index < 0) return problem.message
  const place = problem.field?.startsWith('wrong')
    ? ', неправильна відповідь'
    : problem.field === 'correct'
      ? ', правильна відповідь'
      : ''
  return `Завдання ${index + 1}${place}: ${problem.message[0].toLowerCase()}${problem.message.slice(1)}`
}
