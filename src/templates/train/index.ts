import { lazy } from 'react'
import type { Template } from '../template'
import { Cover } from './Cover'

export const train: Template = {
  id: 'train',
  name: 'Паровозик',
  rule: 'Причепіть вагон із правильною відповіддю',
  stillNote: 'Вагони одразу стають у потяг',
  keys: 'клавіші 1–4 або стрілки — колія, Enter — зчепити',
  switches: [
    {
      key: 'schedule',
      label: 'Вчасно',
      timed: true,
      note: 'Є відлік до відправлення. Хто встиг, отримує прапорець; запізнення нічого не забирає',
    },
  ],
  animatesAnswer: true,
  Cover,
  // Кузов вагона на телефоні прямо й боком: planYard для 4 колій.
  limits: {
    minQuestions: 1,
    answers: [
      { width: 127, height: 36, font: 13 },
      { width: 153, height: 34, font: 13 },
    ],
  },
  Stage: lazy(async () => ({ default: (await import('./Train')).Train })),
  finale: {
    title: 'Потяг вирушає!',
    Scene: lazy(async () => ({
      default: (await import('./Departure')).Departure,
    })),
  },
}
