import { lazy } from 'react'
import type { Template } from '../template'
import { Cover } from './Cover'

export const maze: Template = {
  id: 'maze',
  name: 'Лабіринт',
  rule: 'Доведіть героя до дверей із правильною відповіддю й увійдіть',
  stillNote: 'Герой одразу опиняється на місці, поруч є кнопки-стрілки',
  keys: 'стрілки — іти, клавіші 1–4 — до дверей, ще раз або Enter — увійти',
  picks: [
    {
      key: 'size',
      label: 'Розмір лабіринту',
      note: 'На малому екрані береться найбільший, що вміщається',
      options: [
        { value: 'small', label: 'Малий' },
        { value: 'medium', label: 'Середній' },
        { value: 'large', label: 'Великий' },
      ],
      initial: 'medium',
    },
  ],
  switches: [
    {
      key: 'auto',
      label: 'Герой іде сам',
      note: 'Учень обирає двері, а герой доходить і заходить без підтвердження',
    },
    {
      key: 'fog',
      label: 'Туман',
      note: 'Видно лише коридори поруч і вже пройдені. Відповіді видно завжди',
    },
  ],
  animatesAnswer: true,
  Cover,
  // Таблички на телефоні прямо й боком: layout.ts для 360×640 і 568×320.
  limits: {
    minQuestions: 1,
    answers: [
      { width: 148, height: 46, font: 13 },
      { width: 92, height: 66, font: 13 },
    ],
  },
  Stage: lazy(async () => ({ default: (await import('./Stage')).Stage })),
}
