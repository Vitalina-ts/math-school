import type { Game } from './core/game'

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
  settings: { speed: 'calm', lives: 3, hints: true, explanations: true },
}
