import type { Game } from '../engine/game'

/** Гра за кодом із посилання. undefined — такої немає, відмова — не вдалося завантажити. */
export type LoadGame = (code: string) => Promise<Game | Unplayable | undefined>

/** Гра є, але починати її не можна. */
export type Unplayable = { reasons: string[]; edit: string }

/** Приклади для головної сторінки. Назва шаблону — з реєстру ігор. */
export const examples = [
  { code: 'demo', template: 'balloons', title: 'Таблиця множення' },
  { code: 'fractions', template: 'balloons', title: 'Дії з дробами' },
  { code: 'train', template: 'train', title: 'Таблиця множення' },
  { code: 'train-fractions', template: 'train', title: 'Дії з дробами' },
  { code: 'maze', template: 'maze', title: 'Таблиця множення' },
  { code: 'maze-fractions', template: 'maze', title: 'Дії з дробами' },
  { code: 'race', template: 'race', title: 'Таблиця множення' },
  { code: 'race-fractions', template: 'race', title: 'Дії з дробами' },
  { code: 'mole', template: 'mole', title: 'Таблиця множення' },
  { code: 'mole-fractions', template: 'mole', title: 'Дії з дробами' },
]

/** Приклади, вбудовані в сайт. */
export async function loadExample(code: string): Promise<Game | undefined> {
  const { demoGame, fractionsGame } = await import('./demoGame')
  // Ті самі набори завдань у кожній грі: змінюється лише назва шаблону.
  return new Map([
    ['demo', demoGame],
    ['fractions', fractionsGame],
    ['train', { ...demoGame, template: 'train' }],
    ['train-fractions', { ...fractionsGame, template: 'train' }],
    ['maze', { ...demoGame, template: 'maze' }],
    ['maze-fractions', { ...fractionsGame, template: 'maze' }],
    ['race', { ...demoGame, template: 'race' }],
    ['race-fractions', { ...fractionsGame, template: 'race' }],
    ['mole', { ...demoGame, template: 'mole' }],
    ['mole-fractions', { ...fractionsGame, template: 'mole' }],
  ]).get(code)
}
