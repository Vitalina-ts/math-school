import { correctOption, type Question } from '../engine/game'
import { MathText } from '../math/MathText'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { ScrollBox } from '../ui/ScrollBox'

type FeedbackProps = {
  /** Що робити, доки відповіді немає. */
  rule: string
  question: Question
  /** undefined — ще не відповіли. */
  correct?: boolean
  /** Рух у полі завершено: можна показати розбір і «Далі». */
  settled: boolean
  explain: boolean
  livesOver: boolean
  last: boolean
  onNext: () => void
}

/**
 * Смуга під полем гри. Місце під неї є завжди, тож похвала поля не зсуває й не
 * закриває. Похвала зникає сама, помилка чекає на «Далі».
 */
export function Feedback({
  rule,
  question,
  correct,
  settled,
  explain,
  livesOver,
  last,
  onNext,
}: FeedbackProps) {
  const right = correctOption(question)?.text ?? ''
  const edge =
    correct === undefined ? 'border-line' : correct ? 'border-ok' : 'border-bad'
  return (
    <div
      className={`z-1 grid [&_.katex]:text-[1.4em]! min-h-16 content-center border-t-4 bg-card px-4 py-2 text-ink sm:min-h-19 sm:px-6 short:col-start-2 short:row-start-2 short:min-h-12 short:border-t-0 short:border-l-4 short:py-1 ${edge}`}
    >
      {correct === undefined && (
        <p className="text-center sm:text-lg short:text-sm">{rule}</p>
      )}
      <div role="status">
        {correct === true && (
          <p className="flex items-center justify-center gap-2 font-heading text-lg font-bold text-ok sm:text-xl short:text-base">
            <Icon name="check" />
            <span>Правильно!</span>
            <span className="text-ink">
              <MathText>{right}</MathText>
            </span>
          </p>
        )}
        {correct === false && (
          <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 short:flex-nowrap short:gap-x-3">
            <div className="min-w-0 flex-1 basis-60 short:basis-0 short:text-sm">
              <p className="flex items-center gap-2 font-heading text-lg font-bold text-bad short:text-sm">
                <Icon name="x" />
                Неправильно
              </p>
              {settled && (
                <>
                  <p>
                    Правильна відповідь:{' '}
                    <b>
                      <MathText>{right}</MathText>
                    </b>
                  </p>
                  {explain && question.explanation && (
                    <ScrollBox className="max-h-[35dvh]">
                      <MathText>{question.explanation}</MathText>
                    </ScrollBox>
                  )}
                  {livesOver && (
                    <p className="font-semibold">Життя скінчилися.</p>
                  )}
                </>
              )}
            </div>
            {settled && (
              <div className="grid flex-1 sm:flex-none short:flex-none">
                <Button autoFocus onClick={onNext}>
                  {last ? 'До підсумку' : 'Далі'}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
