import { useState } from 'react'
import type { StageProps, Template } from '../../src/templates/template'

/**
 * Пробний шаблон з іншою механікою: відповідь спершу обирають, а тоді везуть.
 * Лише для перевірки, що плеєр і ядро не привʼязані до кульок. На сайті його немає.
 */
function ProbeStage({
  questionId,
  choices,
  paused,
  answered,
  progress,
  settings,
  onAnswer,
}: StageProps) {
  const [chosen, setChosen] = useState({ questionId, index: 0 })
  const index = chosen.questionId === questionId ? chosen.index : 0
  return (
    <div data-testid="probe" style={{ padding: 16, textAlign: 'center' }}>
      <output data-testid="cargo">{choices[index].text}</output>
      <button
        type="button"
        disabled={paused || !!answered}
        style={{ minHeight: 44 }}
        onClick={() =>
          setChosen({ questionId, index: (index + 1) % choices.length })
        }
      >
        Інший вантаж
      </button>
      <button
        type="button"
        disabled={paused || !!answered}
        style={{ minHeight: 44 }}
        onClick={() => onAnswer({ questionId, choiceId: choices[index].id })}
      >
        Везти
      </button>
      <p data-testid="track">
        {settings.track}: {progress.correct}/{progress.answered}/
        {progress.total} {answered && (answered.correct ? 'їде' : 'стоїть')}
      </p>
    </div>
  )
}

export const probe: Template = {
  id: 'probe',
  name: 'Пробний шаблон',
  rule: 'Відвезіть правильну відповідь',
  stillNote: 'Вантаж стоїть',
  Cover: () => <p>Обкладинка проби</p>,
  limits: { minQuestions: 1, answers: [] },
  Stage: ProbeStage,
}
