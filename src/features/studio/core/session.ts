import type { Game, Question } from './game'

/** Одне проходження гри. Без React, бази й годинника: час передають у діях. */

export type Answer = {
  questionId: string
  optionId: string
  correct: boolean
}

export type Session = {
  questions: Question[]
  index: number
  lives: number
  answers: Answer[]
  /** finished настає після «Далі», а час зупиняється вже на останній відповіді. */
  phase: 'asking' | 'answered' | 'finished'
  startedAt: number
  endedAt?: number
}

export type Action =
  { type: 'answer'; optionId: string; at: number } | { type: 'next' }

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
): Session {
  return {
    questions: game.questions.map((question) => ({
      ...question,
      options: shuffle(question.options, random),
    })),
    index: 0,
    lives: game.settings.lives,
    answers: [],
    phase: 'asking',
    startedAt: at,
  }
}

/** Дія не до речі (друге натискання, чужа відповідь) нічого не змінює. */
export function step(session: Session, action: Action): Session {
  if (action.type === 'answer') {
    if (session.phase !== 'asking') return session
    const question = session.questions[session.index]
    const option = question.options.find(({ id }) => id === action.optionId)
    if (!option) return session

    const lives = session.lives - (option.correct ? 0 : 1)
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
        },
      ],
      phase: 'answered',
      endedAt: last ? action.at : undefined,
    }
  }

  if (session.phase !== 'answered') return session
  return session.endedAt === undefined
    ? { ...session, index: session.index + 1, phase: 'asking' }
    : { ...session, phase: 'finished' }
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

/** 154000 → «2:34» */
export function formatTime(ms: number) {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
