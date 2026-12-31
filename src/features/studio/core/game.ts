/** Дані гри. Завдання нічого не знають про шаблон, тож підійдуть до будь-якого. */

export type Option = { id: string; text: string; correct: boolean }

export type Question = {
  id: string
  text: string
  /** Рівно один варіант правильний. */
  options: Option[]
  hint?: string
  explanation?: string
}

export type Speed = 'calm' | 'normal' | 'fast'

export type Settings = {
  speed: Speed
  lives: number
  hints: boolean
  explanations: boolean
}

export type Game = { title: string; questions: Question[]; settings: Settings }

/** Що отримує шаблон гри. Рахунок і перехід далі — не його справа. */
export type TemplateProps = {
  question: Question
  speed: Speed
  /** Гра стоїть: відповідь уже дано або відкрито вікно. */
  paused: boolean
  /** Вибрана відповідь, доки показуємо, чи вона правильна. */
  picked?: string
  onAnswer: (optionId: string) => void
}

export const correctOption = ({ options }: Question) =>
  options.find(({ correct }) => correct)
