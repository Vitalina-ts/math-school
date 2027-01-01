import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  copyQuestion,
  limits,
  move,
  newQuestion,
  type QuestionSet,
  type SetQuestion,
} from '../authoring/model'
import type { Field, Problem } from '../authoring/problems'
import { MathText } from '../math/MathText'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { MathField } from './MathField'
import { SymbolBar, type MathInput } from './SymbolBar'

type Props = {
  set: QuestionSet
  current: string
  problems: Problem[]
  /** Показати, чого бракує, навіть у ще не початих полях. */
  checked: boolean
  onChange: (questions: SetQuestion[]) => void
  /** field — куди поставити курсор. */
  onCurrent: (id: string, field?: Field) => void
  children: ReactNode
}

/** Список завдань і одне відкрите. Одне й те саме для гри та для набору. */
export function QuestionsStep({
  set: { questions },
  current,
  problems,
  checked,
  onChange,
  onCurrent,
  children,
}: Props) {
  const [removed, setRemoved] = useState<{
    question: SetQuestion
    index: number
    left: SetQuestion[]
  }>()
  const [news, setNews] = useState('')
  const [left, setLeft] = useState<string[]>([])
  const undo = useRef<HTMLButtonElement>(null)
  const field = useRef<MathInput>(null)
  const index = Math.max(
    questions.findIndex(({ id }) => id === current),
    0,
  )
  const question = questions[index]
  const full = questions.length >= limits.questions

  useEffect(() => {
    if (removed) undo.current?.focus()
  }, [removed])

  const open = (id: string, field?: Field) => {
    if (!left.includes(question.id)) setLeft([...left, question.id])
    onCurrent(id, field)
  }
  const change = (part: Partial<SetQuestion>) =>
    onChange(
      questions.map((one) =>
        one.id === question.id ? { ...one, ...part } : one,
      ),
    )
  const insert = (at: number, added: SetQuestion) => {
    onChange([...questions.slice(0, at), added, ...questions.slice(at)])
    open(added.id, 'text')
  }
  const reorder = (by: -1 | 1) => {
    const target = index + by
    if (target < 0 || target >= questions.length) return
    onChange(move(questions, index, by))
    setNews(`Тепер це завдання № ${target + 1}.`)
  }
  const remove = () => {
    if (questions.length === 1) return
    const rest = questions.filter(({ id }) => id !== question.id)
    setRemoved({ question, index, left: rest })
    onChange(rest)
    onCurrent(rest[Math.min(index, rest.length - 1)].id)
  }

  const problemsOf = (id: string) =>
    problems.filter(({ questionId }) => questionId === id)
  const own = problemsOf(question.id).filter(
    ({ empty }) => !empty || checked || left.includes(question.id),
  )
  // «Повернути» діє, доки список не змінили інакше.
  const canUndo = removed?.left === questions
  const { text, correct, wrong, hint, explanation } = question

  return (
    <div
      className="grid items-start gap-5 lg:grid-cols-[14.5rem_minmax(0,1fr)_15rem]"
      onFocus={({ target }) => {
        if (target.matches('[data-math]'))
          field.current = target as MathInput & Element
      }}
    >
      <nav
        aria-label="Завдання"
        className="min-w-0 rounded-[14px] border border-line bg-card p-2.5"
      >
        <ol className="flex gap-1 overflow-x-auto lg:grid lg:max-h-[70dvh] lg:overflow-y-auto">
          {questions.map((one, i) => {
            const bad =
              (checked || left.includes(one.id)) &&
              problemsOf(one.id).some(({ level }) => level === 'error')
            const on = one.id === question.id
            return (
              <li key={one.id} className="shrink-0 lg:min-w-0">
                <button
                  type="button"
                  aria-current={on ? 'true' : undefined}
                  onClick={() => open(one.id)}
                  className={`flex min-h-13 w-full cursor-pointer items-center gap-2.5 rounded-[9px] border-[1.5px] px-2 py-1 text-left ${on ? 'border-link bg-soft' : 'border-transparent'}`}
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-[7px] text-sm font-semibold ${bad ? 'bg-bad-soft text-bad' : on ? 'bg-blue text-white' : 'bg-soft'}`}
                  >
                    {i + 1}
                  </span>
                  <span
                    className={`max-w-32 truncate py-1 [&_span]:whitespace-nowrap text-sm lg:block lg:max-w-none ${on ? '' : 'hidden'}`}
                  >
                    {one.text.trim() ? (
                      <MathText>{one.text}</MathText>
                    ) : (
                      <span className="text-dim">порожнє</span>
                    )}
                  </span>
                  {bad && (
                    <span className="ml-auto text-bad">
                      <Icon name="warn" />
                      <span className="sr-only">є помилки</span>
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-2 grid">
          <Button
            variant="outline"
            aria-disabled={full}
            onClick={() => !full && insert(questions.length, newQuestion())}
          >
            <Icon name="plus" />
            Додати завдання
          </Button>
        </div>
        <p className="mt-2 text-center text-sm text-dim">
          {questions.length} з {limits.questions}
        </p>
      </nav>

      <div className="grid min-w-0 gap-4">
        {removed && canUndo && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-soft p-3 pl-4">
            <p role="status">Завдання {removed.index + 1} видалено.</p>
            <button
              ref={undo}
              type="button"
              className="min-h-11 cursor-pointer rounded-lg px-3 font-semibold text-link underline"
              onClick={() => {
                const back = [...questions]
                back.splice(removed.index, 0, removed.question)
                onChange(back)
                onCurrent(removed.question.id, 'text')
              }}
            >
              Повернути
            </button>
          </div>
        )}
        <Card>
          <section
            key={question.id}
            aria-labelledby="question"
            className="grid gap-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="question" className="w-full text-lg sm:mr-auto sm:w-auto">
                Завдання {index + 1}
              </h2>
              <Button
                variant="outline"
                aria-label="Перемістити вище"
                title="Перемістити вище"
                aria-disabled={index === 0}
                onClick={() => reorder(-1)}
              >
                <Icon name="up" />
              </Button>
              <Button
                variant="outline"
                aria-label="Перемістити нижче"
                title="Перемістити нижче"
                aria-disabled={index === questions.length - 1}
                onClick={() => reorder(1)}
              >
                <Icon name="down" />
              </Button>
              <Button
                variant="outline"
                aria-label="Дублювати завдання"
                title="Дублювати завдання"
                aria-disabled={full}
                onClick={() =>
                  !full && insert(index + 1, copyQuestion(question))
                }
              >
                <Icon name="copy" />
              </Button>
              <Button
                variant="danger"
                aria-label="Видалити завдання"
                title={
                  questions.length === 1
                    ? 'Останнє завдання видалити не можна'
                    : 'Видалити завдання'
                }
                aria-disabled={questions.length === 1}
                onClick={remove}
              >
                <Icon name="trash" />
              </Button>
            </div>
            <p role="status" className="sr-only">
              {news}
            </p>
            <SymbolBar
              // Ще нічого не вибрано — знак іде в умову.
              getField={() =>
                field.current?.isConnected
                  ? field.current
                  : document.querySelector<HTMLInputElement>(
                      '[data-field="text"]',
                    )
              }
            />
            <MathField
              name="text"
              label="Умова"
              placeholder="Наприклад: 6 × 9 = ?"
              maxLength={limits.text}
              value={text}
              problems={own}
              always
              onValue={(value) => change({ text: value })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <MathField
                name="correct"
                label="Правильна"
                good
                maxLength={limits.answer}
                value={correct}
                problems={own}
                onValue={(value) => change({ correct: value })}
              />
              {wrong.map((value, i) => (
                <MathField
                  key={i}
                  name={`wrong${i}` as Field}
                  label={`Неправильна ${i + 1}${i ? ' (якщо треба)' : ''}`}
                  maxLength={limits.answer}
                  value={value}
                  problems={own}
                  onValue={(next) =>
                    change({
                      wrong: wrong.map((old, j) => (i === j ? next : old)),
                    })
                  }
                />
              ))}
            </div>
            {(
              [
                ['hint', 'Підказка', hint],
                ['explanation', 'Пояснення', explanation],
              ] as const
            ).map(([name, label, value]) => (
              <details key={name} className="border-t border-line pt-1">
                <summary className="min-h-12 cursor-pointer py-3 font-semibold">
                  {label}{' '}
                  <span className="text-sm font-normal text-dim">
                    {value.trim() ? 'заповнено' : 'якщо потрібно'}
                  </span>
                </summary>
                <MathField
                  name={name}
                  label={
                    name === 'hint'
                      ? 'Учень відкриє її сам'
                      : 'Учень побачить після помилки'
                  }
                  multiline
                  maxLength={limits.note}
                  value={value}
                  problems={own}
                  onValue={(next) => change({ [name]: next })}
                />
              </details>
            ))}
          </section>
        </Card>
      </div>
      <div className="grid min-w-0 gap-4">{children}</div>
    </div>
  )
}
