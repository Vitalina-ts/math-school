import { lazy } from 'react'
import type { Template } from '../template'
import { Cover } from './Cover'

const more = 'N або пробіл — наступні кроти'

export const mole: Template = {
  id: 'mole',
  name: 'Кріт',
  rule: 'Накрийте сачком крота з правильною відповіддю',
  stillNote: 'Кроти стоять і не ховаються, таблички видно завжди',
  keys: 'клавіші 1–4 — відповідь',
  picks: [
    {
      key: 'signs',
      label: 'Таблички',
      note: 'По дві чи по одній таблички ховаються разом із кротами й повертаються: треба памʼятати. «Без руху» їх не ховає',
      options: [
        { value: 'all', label: 'Завжди видно' },
        { value: 'two', label: 'По дві', keys: more },
        { value: 'one', label: 'По одній', keys: more },
      ],
      initial: 'all',
    },
  ],
  animatesAnswer: true,
  Cover,
  // Табличка на телефоні прямо й боком, з кнопкою «Наступні»: layout.ts
  // для 360×640 і 568×320. Про обране правило конструктор тут не знає.
  limits: {
    minQuestions: 1,
    answers: [
      { width: 155, height: 47, font: 13 },
      { width: 117, height: 67, font: 13 },
    ],
  },
  Stage: lazy(async () => ({ default: (await import('./Stage')).Stage })),
  finale: {
    title: 'Урожай зібрано!',
    Scene: lazy(async () => ({ default: (await import('./Harvest')).Harvest })),
  },
}
