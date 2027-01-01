import type { Game, Question, Settings } from '../engine/game'

const settings: Settings = {
  speed: 'calm',
  lives: 3,
  hints: true,
  explanations: true,
  still: false,
}

const example = (a: number, b: number, wrong: number[], hint: string) => ({
  id: `${a}x${b}`,
  text: `${a} × ${b} = ?`,
  options: [a * b, ...wrong].map((value, i) => ({
    id: String(value),
    text: String(value),
    correct: i === 0,
  })),
  hint,
  explanation: `${a} × ${b} = ${a * b}. Перевірте: ${a * b} : ${b} = ${a}.`,
})

/** Приклад, щоб спробувати гру. Справжні ігри створюватиме викладач. */
export const demoGame: Game = {
  title: 'Таблиця множення',
  template: 'balloons',
  questions: [
    example(4, 7, [24, 32, 27], '4 × 7 — це двічі по 2 × 7.'),
    example(6, 9, [56, 45, 63], '6 × 10 = 60. Відніміть 6.'),
    example(7, 8, [54, 48, 63], '7 × 7 = 49. Додайте 7.'),
    example(3, 9, [24, 29, 36], '3 × 10 = 30. Відніміть 3.'),
    example(8, 6, [42, 54, 46], '8 × 5 = 40. Додайте 8.'),
    example(9, 9, [72, 89, 99], '9 × 10 = 90. Відніміть 9.'),
    example(6, 7, [36, 48, 49], '6 × 6 = 36. Додайте 6.'),
    example(8, 8, [56, 72, 66], '8 × 4 = 32. Подвойте.'),
  ],
  settings,
}

const fraction = (
  sum: string,
  correct: string,
  wrong: string[],
  hint: string,
  explanation: string,
): Question => ({
  id: sum,
  text: `${sum} = ?`,
  options: [correct, ...wrong].map((text, i) => ({
    id: text,
    text,
    correct: i === 0,
  })),
  hint,
  explanation,
})

/** Другий приклад: на ньому видно формули. */
export const fractionsGame: Game = {
  title: 'Дії з дробами',
  template: 'balloons',
  questions: [
    fraction(
      '{1/2} + {1/4}',
      '{3/4}',
      ['{2/6}', '{1/6}', '{2/4}'],
      'Зведіть до знаменника 4.',
      '{2/4} + {1/4} = {3/4}',
    ),
    fraction(
      '{2/3} − {1/6}',
      '{1/2}',
      ['{1/3}', '{1/6}', '{2/3}'],
      'Зведіть до знаменника 6, а тоді скоротіть.',
      '{4/6} − {1/6} = {3/6} = {1/2}',
    ),
    fraction(
      '{3/5} + {1/10}',
      '{7/10}',
      ['{4/15}', '{4/10}', '{3/10}'],
      'Зведіть до знаменника 10.',
      '{6/10} + {1/10} = {7/10}',
    ),
    fraction(
      '{5/8} − {1/4}',
      '{3/8}',
      ['{4/4}', '{4/8}', '{1/8}'],
      'Зведіть до знаменника 8.',
      '{5/8} − {2/8} = {3/8}',
    ),
    fraction(
      '{1/3} + {1/2}',
      '{5/6}',
      ['{2/5}', '{2/6}', '{1/6}'],
      'Зведіть до знаменника 6.',
      '{2/6} + {3/6} = {5/6}',
    ),
  ],
  settings,
}
