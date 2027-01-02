import { correctOption, type Game } from '../engine/game'
import { formatTime, summary, type Session } from '../engine/session'
import { MathText } from '../math/MathText'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { PageShell } from '../ui/PageShell'
import { ScrollBox } from '../ui/ScrollBox'
import { FocusHeading } from './FocusHeading'
import { plural } from './plural'

type ResultProps = {
  game: Game
  session: Session
  onRestart: () => void
  onRepeat: () => void
  onExit: () => void
}

const marks = {
  correct: { note: 'правильно', style: 'bg-ok-soft text-ok' },
  wrong: { note: 'помилка', style: 'bg-bad-soft text-bad' },
  skipped: { note: 'без відповіді', style: 'bg-soft text-dim' },
}

/** Спершу підсумок, далі розбір помилок. Результат ніде не зберігається. */
export function Result({
  game,
  session,
  onRestart,
  onRepeat,
  onExit,
}: ResultProps) {
  const { total, correct, wrong, skipped, ms } = summary(session)
  const facts = [
    `Час ${formatTime(ms)}`,
    ...(session.endless ? [] : [`лишилося життів: ${session.lives}`]),
    ...(skipped > 0 ? [`без відповіді: ${skipped}`] : []),
  ].join(', ')

  return (
    <PageShell>
      <title>{`Результат: ${game.title} · Math Studio`}</title>
      <div className="grid gap-6">
        <Card>
          <div className="grid gap-5 lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-8">
            <div>
              <p className="text-dim">{game.title}</p>
              <p className="font-heading text-5xl font-bold">
                {correct} з {total}
              </p>
            </div>
            <div>
              <FocusHeading className="text-xl">
                {session.lives === 0 ? 'Життя скінчилися' : 'Гру пройдено!'}
              </FocusHeading>
              <p className="mt-1">{facts}.</p>
              <ol
                aria-label="Відповіді за завданнями"
                className="mt-3 flex max-w-84 flex-wrap gap-1.5"
              >
                {session.questions.map(({ id }, i) => {
                  const answer = session.answers.at(i)
                  const mark = !answer
                    ? 'skipped'
                    : answer.correct
                      ? 'correct'
                      : 'wrong'
                  const { note, style } = marks[mark]
                  return (
                    <li
                      key={id}
                      className={`grid size-9 place-items-center rounded-lg text-sm font-bold ${style}`}
                    >
                      <span aria-hidden="true">
                        {mark === 'wrong' ? <Icon name="x" /> : i + 1}
                      </span>
                      <span className="sr-only">
                        Завдання {i + 1}: {note}
                      </span>
                    </li>
                  )
                })}
              </ol>
            </div>
            <div className="grid gap-2.5 sm:flex sm:flex-wrap">
              {wrong > 0 && (
                <Button onClick={onRepeat}>
                  <Icon name="redo" />
                  Повторити {wrong}{' '}
                  {plural(wrong, ['помилку', 'помилки', 'помилок'])}
                </Button>
              )}
              <Button
                variant={wrong > 0 ? 'outline' : 'primary'}
                onClick={onRestart}
              >
                Грати ще раз
              </Button>
              <Button variant="outline" onClick={onExit}>
                Вийти
              </Button>
            </div>
          </div>
        </Card>

        {wrong > 0 && (
          <section aria-labelledby="mistakes">
            <h2 id="mistakes" className="mb-3 text-lg">
              Розберіть помилки
            </h2>
            <ul className="grid gap-3.5">
              {session.answers.map((answer, i) => {
                if (answer.correct) return null
                const question = session.questions[i]
                const picked = question.options.find(
                  ({ id }) => id === answer.optionId,
                )
                return (
                  <li key={question.id} className="wrap-anywhere">
                    <Card>
                      <dl className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
                        <div className="col-span-2 sm:col-span-1">
                          <dt className="text-sm text-dim">Завдання {i + 1}</dt>
                          <dd className="text-xl font-semibold">
                            <ScrollBox>
                              <MathText>{question.text}</MathText>
                            </ScrollBox>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-dim">Ваша відповідь</dt>
                          <dd className="flex items-center gap-2 text-xl font-semibold text-bad">
                            <Icon name="x" />
                            <span>
                              <MathText>{picked?.text ?? ''}</MathText>
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-dim">Правильна</dt>
                          <dd className="flex items-center gap-2 text-xl font-semibold text-ok">
                            <Icon name="check" />
                            <span>
                              <MathText>
                                {correctOption(question)?.text ?? ''}
                              </MathText>
                            </span>
                          </dd>
                        </div>
                      </dl>
                      {game.settings.explanations && question.explanation && (
                        <div className="mt-4 rounded-[9px] bg-soft px-4 py-3">
                          <ScrollBox>
                            <MathText>{question.explanation}</MathText>
                          </ScrollBox>
                        </div>
                      )}
                    </Card>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        <p className="text-sm text-dim">
          Результат видно лише на цьому екрані. Ми його не зберігаємо.
        </p>
      </div>
    </PageShell>
  )
}
