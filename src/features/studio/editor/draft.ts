import type { Game, Question, Settings } from '../core/game'

/** Завдання так, як його зберігає база. */
export type StoredQuestion = {
  id: string
  text: string
  correct: string
  wrong: string[]
  hint?: string
  explanation?: string
}

/** Те саме у формі: порожні поля ще дозволено, неправильних завжди три. */
export type DraftQuestion = Required<StoredQuestion>
export type Draft = {
  title: string
  questions: DraftQuestion[]
  settings: Settings
}

export const maxQuestions = 50
const wrongFields = 3

export const newQuestion = (): DraftQuestion => ({
  id: crypto.randomUUID(),
  text: '',
  correct: '',
  wrong: Array<string>(wrongFields).fill(''),
  hint: '',
  explanation: '',
})

export const newDraft = (): Draft => ({
  title: '',
  questions: [newQuestion()],
  settings: { speed: 'calm', lives: 3, hints: true, explanations: true },
})

export const toDraft = (
  title: string,
  settings: Settings,
  questions: StoredQuestion[],
): Draft => ({
  title,
  settings,
  questions: questions.map((question) => ({
    ...question,
    wrong: Array.from(
      { length: wrongFields },
      (_, i) => question.wrong[i] ?? '',
    ),
    hint: question.hint ?? '',
    explanation: question.explanation ?? '',
  })),
})

export const toStored = ({ questions }: Draft): StoredQuestion[] =>
  questions.map(({ id, text, correct, wrong, hint, explanation }) => ({
    id,
    text: text.trim(),
    correct: correct.trim(),
    wrong: wrong.map((value) => value.trim()).filter(Boolean),
    ...(hint.trim() && { hint: hint.trim() }),
    ...(explanation.trim() && { explanation: explanation.trim() }),
  }))

export function toGame(
  title: string,
  settings: Settings,
  questions: StoredQuestion[],
): Game {
  return {
    title,
    settings,
    questions: questions.map(
      ({ id, text, correct, wrong, hint, explanation }): Question => ({
        id,
        text,
        hint,
        explanation,
        options: [correct, ...wrong].map((value, i) => ({
          id: String(i),
          text: value,
          correct: i === 0,
        })),
      }),
    ),
  }
}

export type QuestionErrors = {
  text?: string
  correct?: string
  wrong?: (string | undefined)[]
}

/** Помилки за номером завдання. Порожній обʼєкт — усе гаразд. */
export function draftErrors({ title, questions }: Draft) {
  const errors: { title?: string; questions: Record<string, QuestionErrors> } =
    { questions: {} }
  if (!title.trim()) errors.title = 'Введіть назву гри.'

  for (const question of questions) {
    const found: QuestionErrors = {}
    const correct = question.correct.trim()
    const wrong = question.wrong.map((value) => value.trim())
    if (!question.text.trim()) found.text = 'Введіть завдання.'
    if (!correct) found.correct = 'Введіть правильну відповідь.'
    const messages = wrong.map((value, i): string | undefined => {
      if (!value) return
      if (value === correct) return 'Збігається з правильною.'
      if (wrong.indexOf(value) < i) return 'Такий варіант уже є.'
    })
    if (!wrong.some(Boolean)) messages[0] = 'Потрібен хоча б один.'
    if (messages.some(Boolean)) found.wrong = messages
    if (Object.keys(found).length) errors.questions[question.id] = found
  }
  return errors
}

export const isValid = (errors: ReturnType<typeof draftErrors>) =>
  !errors.title && Object.keys(errors.questions).length === 0

/** Міняє місцями сусідні завдання. */
export function move<T>(items: T[], index: number, by: -1 | 1) {
  const result = [...items]
  const target = index + by
  if (target < 0 || target >= items.length) return result
  ;[result[index], result[target]] = [result[target], result[index]]
  return result
}
