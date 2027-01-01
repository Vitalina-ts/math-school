import { lazy } from 'react'
import type { Template } from '../template'
import { Cover } from './Cover'

export const balloons: Template = {
  id: 'balloons',
  name: 'Повітряні кульки',
  rule: 'Лусніть кульку з правильною відповіддю',
  stillNote: 'Кульки стоять на місці',
  Cover,
  // Телефон прямо й боком: Balloons.tsx, довгі відповіді.
  limits: {
    minQuestions: 1,
    answers: [
      { width: 115, height: 94, font: 13 },
      { width: 97, height: 70, font: 13 },
    ],
  },
  Stage: lazy(async () => ({ default: (await import('./Balloons')).Balloons })),
}
