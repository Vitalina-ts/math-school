import type { ComponentType } from 'react'
import type { Speed, TemplateSettings } from '../engine/game'

/** Варіант відповіді. Чи він правильний, шаблон не знає й підказати не може. */
export type Choice = { id: string; text: string }

/** Уже дана відповідь: як вона змінила поле, вирішує шаблон. */
export type Past = { correct: boolean; mark?: string }

/** Що отримує шаблон. Рахунок, життя й перехід далі — справа ядра та плеєра. */
export type StageProps = {
  /** Нове завдання — новий номер. Саме поле гри між завданнями лишається. */
  questionId: string
  /** Уже перемішані. Клавіші 1–4 рахують їх у цьому порядку. */
  choices: Choice[]
  speed: Speed
  /** Без руху: усі відповіді стоять на місці. */
  still: boolean
  /** Відкрито вікно паузи: завмирає все. Відповідь — окремо, в answered. */
  paused: boolean
  /** Дана відповідь. Яка правильна, шаблон дізнається лише тепер. */
  answered?: { choiceId: string; correct: boolean; correctId: string }
  /** Скільки пройдено: для вагонів, дороги чи траси. Разом із даною відповіддю. */
  progress: { answered: number; correct: number; total: number }
  /** Відповіді за порядком, разом із даною. */
  history: Past[]
  /** Власні налаштування цієї гри. Чого бракує, шаблон доповнює сам. */
  settings: TemplateSettings
  /** Відповідь разом із її завданням: запізнілу плеєр відкине. */
  onAnswer: (answer: {
    questionId: string
    choiceId: string
    /** Рішення до відповіді. Повернеться в history цієї відповіді. */
    mark?: string
  }) => void
  /** Рух після відповіді завершено. Потрібне лише разом з animatesAnswer. */
  onSettled: (questionId: string) => void
}

/** Власне правило гри. Вмикає викладач; стан — у settings[key]. */
export type TemplateSwitch = {
  key: string
  label: string
  note: string
  /** Є відлік: учневі не можна обіцяти, що поспішати не треба. */
  timed?: true
}

/** Власне правило з кількома варіантами. Обраний — у settings[key]. */
export type TemplatePick = {
  key: string
  label: string
  note: string
  /** keys — клавіші, які додає цей варіант. */
  options: { value: string; label: string; keys?: string }[]
  /** Діє, доки викладач не обрав, і замість невідомого значення. */
  initial: string
  /** Менше завдань — правило не діє, і учневі про нього не кажуть. */
  from?: number
}

/** Найменше місце під відповідь у пікселях і найменші літери в ньому. */
export type AnswerBox = { width: number; height: number; font: number }

export type FinaleProps = {
  paused?: boolean
  still: boolean
  /** Правильні відповіді учня за порядком. */
  answers: string[]
  /** Усі відповіді за порядком. */
  history: Past[]
  settings: TemplateSettings
  /** Сцена дограла. Без руху її завершує лише учень. */
  onDone: () => void
}

export type Template = {
  id: string
  name: string
  /** Що робити учневі, одним реченням. */
  rule: string
  /** Що означає «Без руху» в цій грі. */
  stillNote: string
  Cover: ComponentType
  /** Що гра гарантує на будь-якому екрані. Решту не пропустить конструктор. */
  limits: {
    minQuestions: number
    /** Відповідь має вміститися в кожне з цих місць. */
    answers: AnswerBox[]
    /** Порада для коротких наборів. Гри не забороняє. */
    short?: { below: number; message: string }
  }
  /**
   * Підпис власних клавіш. Якщо він є, цифри обробляє сама гра.
   * Інакше 1–4 одразу дають відповідь.
   */
  keys?: string
  /** Після відповіді є рух: плеєр іде далі лише після onSettled. */
  animatesAnswer?: true
  switches?: TemplateSwitch[]
  picks?: TemplatePick[]
  /** Сцена перед підсумком, якщо гру пройдено й є правильні відповіді. */
  finale?: { title: string; Scene: ComponentType<FinaleProps> }
  /** Поле гри. Завантажується окремо, коли гру почали. */
  Stage: ComponentType<StageProps>
}
