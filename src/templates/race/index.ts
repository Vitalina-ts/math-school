import { lazy } from 'react'
import type { Template } from '../template'
import { Cover } from './Cover'
import { streakForNitro } from './race'

export const race: Template = {
  id: 'race',
  name: 'Перегони',
  rule: 'Оберіть правильну відповідь: вона додає швидкості',
  stillNote: 'Дорога стоїть, машини одразу опиняються на нових місцях',
  keys: 'клавіші 1–4 — відповідь',
  picks: [
    {
      key: 'rivals',
      label: 'Суперники',
      note: 'Їдуть після кожної відповіді учня. Сильніший правильно відповідає на 50, 70 або 90 % завдань. Якщо життів мало, вирішують вони, а не суперники. Швидкість на перемогу не впливає',
      options: [
        { value: 'none', label: 'Немає' },
        { value: 'easy', label: 'Легкі' },
        { value: 'even', label: 'Рівні' },
        { value: 'strong', label: 'Сильні' },
      ],
      initial: 'even',
    },
    {
      key: 'nitro',
      label: 'Нітро',
      note: 'Заряджається після трьох правильних поспіль, тож потрібно щонайменше 4 завдання. Учень вмикає його до відповіді. Правильній додає чверть відрізка. Помилка витрачає лише ввімкнене нітро, а невикористаний заряд лишається',
      options: [
        {
          value: 'student',
          label: 'Вмикає учень',
          keys: 'N або пробіл — нітро',
        },
        { value: 'off', label: 'Немає' },
      ],
      initial: 'student',
      from: streakForNitro + 1,
    },
  ],
  switches: [
    {
      key: 'place',
      label: 'Показувати місце',
      note: 'Номер місця видно під час гри й на фініші. За однакової відстані попереду учень',
    },
  ],
  animatesAnswer: true,
  Cover,
  // Кнопка на телефоні прямо й боком: layout.ts для 360×640 і 568×320.
  limits: {
    minQuestions: 1,
    short: {
      below: 4,
      message:
        'До 3 завдань нітро не зарядиться, а рівні суперників майже однакові.',
    },
    answers: [
      { width: 151, height: 47, font: 13 },
      { width: 118, height: 79, font: 13 },
    ],
  },
  Stage: lazy(async () => ({ default: (await import('./Stage')).Stage })),
  finale: {
    title: 'Фініш!',
    Scene: lazy(async () => ({ default: (await import('./Finish')).Finish })),
  },
}
