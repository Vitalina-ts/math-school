import type { Game, Question } from './game'

/** Одне проходження гри. Без React, бази й годинника: час передають у діях. */

export type Answer = {
  questionId: string
  optionId: string
  correct: boolean
  /** Позначка шаблону до відповіді. Ядро її лише зберігає. */
  mark?: string
}

export type Session = {
  /** Номер проходження: подія з попереднього не діє в наступному. */
  run: number
  questions: Question[]
  index: number
  lives: number
  /** Помилка не забирає життя. */
  endless?: true
  answers: Answer[]
  /** finished настає після «Далі», а час зупиняється вже на останній відповіді. */
  phase: 'asking' | 'answered' | 'finished'
  /** Рух у полі після цієї відповіді завершено. */
  settled?: boolean
  startedAt: number
  endedAt?: number
  /** Гра на паузі від цієї миті. */
  pausedAt?: number
}

export type Action =
  | { type: 'answer'; optionId: string; at: number; mark?: string }
  | { type: 'next' }
  | { type: 'settle' }
  | { type: 'pause'; at: number }
  | { type: 'resume'; at: number }

/** Хід: одне завдання одного проходження. */
export type Turn = { run: number; questionId: string }

/** Відповідь, кінець руху й «Далі» належать певному ходу, а пауза — усій грі. */
export type TurnEvent =
  | {
      turn: Turn
      action: Extract<Action, { type: 'answer' | 'next' | 'settle' }>
    }
  | { action: Extract<Action, { type: 'pause' | 'resume' }> }

function shuffle<T>(items: T[], random: () => number) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** Порядок завдань лишається, а варіанти щоразу перемішані. */
export function startSession(
  game: Game,
  at: number,
  random: () => number = Math.random,
  run = 0,
): Session {
  return {
    run,
    questions: game.questions.map((question) => ({
      ...question,
      options: shuffle(question.options, random),
    })),
    index: 0,
    lives: game.settings.lives,
    ...(game.settings.endless && { endless: true }),
    answers: [],
    phase: 'asking',
    startedAt: at,
  }
}

/** Дія не до речі (друге натискання, чужа відповідь) нічого не змінює. */
export function step(session: Session, action: Action): Session {
  if (action.type === 'pause') {
    return session.pausedAt !== undefined
      ? session
      : { ...session, pausedAt: action.at }
  }
  if (action.type === 'resume') {
    if (session.pausedAt === undefined) return session
    return {
      ...session,
      pausedAt: undefined,
      // Пауза не йде в час гри. Після останньої відповіді час уже зупинено.
      startedAt:
        session.endedAt === undefined
          ? session.startedAt + action.at - session.pausedAt
          : session.startedAt,
    }
  }
  // Рух міг завершитися в ту саму мить, що й натиснули паузу. Повтор не діє.
  if (action.type === 'settle')
    return session.phase === 'answered' && !session.settled
      ? { ...session, settled: true }
      : session
  if (session.pausedAt !== undefined) return session

  if (action.type === 'answer') {
    if (session.phase !== 'asking') return session
    const question = session.questions[session.index]
    const option = question.options.find(({ id }) => id === action.optionId)
    if (!option) return session

    const lives = session.lives - (option.correct || session.endless ? 0 : 1)
    const last = lives === 0 || session.index === session.questions.length - 1
    return {
      ...session,
      lives,
      answers: [
        ...session.answers,
        {
          questionId: question.id,
          optionId: option.id,
          correct: option.correct,
          ...(action.mark !== undefined && { mark: action.mark }),
        },
      ],
      phase: 'answered',
      endedAt: last ? action.at : undefined,
    }
  }

  if (session.phase !== 'answered') return session
  return session.endedAt === undefined
    ? { ...session, index: session.index + 1, phase: 'asking', settled: false }
    : { ...session, phase: 'finished' }
}

/** Те саме, але запізніла подія з іншого завдання чи проходження не діє. */
export function stepTurn(session: Session, event: TurnEvent): Session {
  if (
    'turn' in event &&
    (event.turn.run !== session.run ||
      event.turn.questionId !== session.questions[session.index].id)
  )
    return session
  return step(session, event.action)
}

export function summary(session: Session) {
  const correct = session.answers.filter((answer) => answer.correct).length
  return {
    total: session.questions.length,
    correct,
    wrong: session.answers.length - correct,
    /** Не дійшли: життя скінчилися раніше. */
    skipped: session.questions.length - session.answers.length,
    ms: (session.endedAt ?? session.startedAt) - session.startedAt,
  }
}

/** Та сама гра лише із завданнями, де була помилка. */
export function mistakesOnly(game: Game, session: Session): Game {
  const wrong = new Set(
    session.answers
      .filter((answer) => !answer.correct)
      .map(({ questionId }) => questionId),
  )
  return {
    ...game,
    questions: game.questions.filter(({ id }) => wrong.has(id)),
  }
}

/** 154000 → «2:34» */
export function formatTime(ms: number) {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
