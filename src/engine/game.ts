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
  /** Помилки рахуються, але життів не забирають. Немає поля — вимкнено. */
  endless?: boolean
  hints: boolean
  explanations: boolean
  /** Без руху: відповіді стоять на місці. */
  still: boolean
}

/** Власні налаштування шаблону, наприклад розмір лабіринту. Ядро їх не читає. */
export type TemplateSettings = Readonly<
  Record<string, string | number | boolean>
>

export type Game = {
  title: string
  /** Назва шаблону. Ядро її лише зберігає: шаблон шукає сторінка. */
  template: string
  questions: Question[]
  settings: Settings
  templateSettings?: TemplateSettings
}

export const correctOption = ({ options }: Question) =>
  options.find(({ correct }) => correct)
