import type { Question } from '../../src/engine/game'
import type { StageProps, Template } from '../../src/templates/template'

/** У всіх завдань однакові номери варіантів: чужу відповідь легко сплутати. */
export const lateGame: Question[] = ['q1', 'q2', 'q3'].map((id) => ({
  id,
  text: id,
  options: [
    { id: 'a', text: 'так', correct: true },
    { id: 'b', text: 'ні', correct: false },
  ],
}))

type Event = Parameters<StageProps['onAnswer']>[0]
// Поза компонентом, щоб події пережили навіть нове проходження.
const settled: (() => void)[] = []
const sent: { event: Event; onAnswer: StageProps['onAnswer'] }[] = []

/** Шаблон, що надсилає запізнілі події. Лише для тестів. */
function LateStage({ questionId, onAnswer, onSettled }: StageProps) {
  const answer = (choiceId: string) => {
    const event = { questionId, choiceId }
    sent.push({ event, onAnswer })
    onAnswer(event)
  }
  return (
    <div>
      <button type="button" onClick={() => answer('a')}>
        Так
      </button>
      <button type="button" onClick={() => answer('b')}>
        Ні
      </button>
      <button
        type="button"
        onClick={() => {
          for (const { event, onAnswer: old } of sent) {
            // І свіжим обробником, і тим, що лишився від старого завдання.
            if (event.questionId !== questionId) onAnswer(event)
            old(event)
          }
        }}
      >
        Старі відповіді
      </button>
      <button type="button" onClick={() => onSettled('q1')}>
        Завершити q1
      </button>
      <button
        type="button"
        onClick={() => {
          const settle = () => onSettled(questionId)
          settled.push(settle)
          settle()
        }}
      >
        Завершити
      </button>
      <button type="button" onClick={() => settled.forEach((old) => old())}>
        Старі завершення
      </button>
    </div>
  )
}

export const late: Template = {
  id: 'late',
  name: 'Запізнілі події',
  rule: 'Лише для тестів',
  stillNote: 'Стоїть',
  keys: 'немає',
  animatesAnswer: true,
  Cover: () => null,
  limits: { minQuestions: 1, answers: [] },
  Stage: LateStage,
}
