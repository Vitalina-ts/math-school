import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { Balloons } from './balloons/Balloons'
import { correctOption, type Game } from './core/game'
import { MathText } from './math/MathText'
import {
  formatTime,
  startSession,
  step,
  summary,
  type Session,
} from './core/session'

/** Скільки видно «Правильно!» перед наступним завданням. */
const praiseMs = 1100

/** Гра від початкового екрана до підсумку. Нічого не зберігає. */
export function GamePlayer({
  game,
  intro,
}: {
  game: Game
  /** Додатковий вміст початкового екрана. */
  intro?: ReactNode
}) {
  // Кожне проходження має свій номер, щоб «Ще раз» починало все спочатку.
  const [round, setRound] = useState(0)
  const [playing, setPlaying] = useState(false)

  if (playing) {
    return (
      <Round
        key={round}
        game={game}
        onRestart={() => setRound(round + 1)}
        onExit={() => {
          setRound(round + 1)
          setPlaying(false)
        }}
      />
    )
  }
  return (
    <Screen>
      <Heading focus={round > 0}>{game.title}</Heading>
      <p className="mt-3">Лопайте кульку з правильною відповіддю.</p>
      <ul className="mt-4 list-disc space-y-1 pl-5">
        <li>Завдань: {game.questions.length}</li>
        <li>Життів: {game.settings.lives}. Помилка забирає одне</li>
        <li>Можна не поспішати: кульки повертаються</li>
        <li>На компʼютері працюють клавіші 1–4, кульки зліва направо</li>
      </ul>
      {intro}
      <div className="mt-6">
        <Button onClick={() => setPlaying(true)}>Почати гру</Button>
      </div>
    </Screen>
  )
}

export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="game-screen grid min-h-dvh place-items-center bg-lav px-4 py-8">
      <div className="w-full max-w-xl">
        <Card>{children}</Card>
      </div>
    </main>
  )
}

/** Екран змінився, тож фокус переходить на його заголовок. */
function Heading({
  focus = true,
  children,
}: {
  focus?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <h1 ref={ref} tabIndex={-1} className="font-heading text-h2 outline-none">
      {children}
    </h1>
  )
}

function Round({
  game,
  onRestart,
  onExit,
}: {
  game: Game
  onRestart: () => void
  onExit: () => void
}) {
  const [session, dispatch] = useReducer(step, undefined, () =>
    startSession(game, Date.now()),
  )
  const [leaving, setLeaving] = useState(false)
  const [hintFor, setHintFor] = useState<string>()
  const questionRef = useRef<HTMLHeadingElement>(null)

  const { phase, index } = session
  const question = session.questions[index]
  const answer = phase === 'answered' ? session.answers[index] : undefined
  const praise = answer?.correct ?? false

  const handleAnswer = useCallback(
    (optionId: string) =>
      dispatch({ type: 'answer', optionId, at: Date.now() }),
    [],
  )

  useEffect(() => {
    if (!praise || leaving) return
    const timer = setTimeout(() => dispatch({ type: 'next' }), praiseMs)
    return () => clearTimeout(timer)
  }, [praise, leaving, index])

  useEffect(() => {
    questionRef.current?.focus()
  }, [index])

  if (phase === 'finished') {
    return <Result session={session} onRestart={onRestart} onExit={onExit} />
  }

  const hintOpen = hintFor === question.id
  return (
    <main className="game-screen flex min-h-dvh flex-col bg-lav">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-ink px-4 py-2 text-white md:px-6">
        <p className="min-w-0 font-bold wrap-anywhere">{game.title}</p>
        <div className="sm:order-1">
          <Button variant="accent" onClick={() => setLeaving(true)}>
            Вийти
          </Button>
        </div>
        <div className="flex w-full justify-between gap-x-10 sm:w-auto">
          <p>
            Завдання {index + 1} з {session.questions.length}
          </p>
          <p>
            Життя: {session.lives} з {game.settings.lives}
          </p>
        </div>
      </header>

      <div className="px-4 pt-5 pb-3 text-center short:flex short:flex-wrap short:items-center short:justify-center short:gap-x-6 short:py-2">
        <h1
          ref={questionRef}
          tabIndex={-1}
          className="font-heading text-h2 outline-none md:text-h1 short:text-h2"
        >
          <MathText>{question.text}</MathText>
        </h1>
        <p className="mt-1 short:sr-only">
          Лопніть кульку з правильною відповіддю
        </p>
        {game.settings.hints && question.hint && (
          <div className="mt-3 short:mt-0 short:flex short:items-center short:gap-3">
            <Button
              variant="outline"
              aria-expanded={hintOpen}
              onClick={() => setHintFor(hintOpen ? undefined : question.id)}
            >
              Підказка
            </Button>
            <p
              role="status"
              className={hintOpen ? 'mt-2 font-bold short:mt-0' : ''}
            >
              {hintOpen && <MathText>{question.hint}</MathText>}
            </p>
          </div>
        )}
      </div>

      <div className="relative grid min-h-56 flex-1 place-items-center">
        <Balloons
          question={question}
          speed={game.settings.speed}
          paused={phase !== 'asking' || leaving}
          picked={answer?.optionId}
          onAnswer={handleAnswer}
        />
        <div role="status" className="relative px-4">
          {praise && (
            <p className="rounded-14 bg-white px-6 py-4 font-heading text-h3">
              ✓ Правильно!
            </p>
          )}
          {answer && !praise && (
            <div className="my-4 w-full max-w-md rounded-14 bg-white p-6">
              <p className="font-heading text-h3">✗ Неправильно</p>
              <p className="mt-3">
                Правильна відповідь:{' '}
                <b>
                  <MathText>{correctOption(question)?.text ?? ''}</MathText>
                </b>
              </p>
              {game.settings.explanations && question.explanation && (
                <p className="mt-2">
                  <MathText>{question.explanation}</MathText>
                </p>
              )}
              {session.lives === 0 && (
                <p className="mt-2 font-bold">Життя скінчилися.</p>
              )}
              <div className="mt-5">
                <Button autoFocus onClick={() => dispatch({ type: 'next' })}>
                  {session.endedAt === undefined ? 'Далі' : 'До підсумку'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={leaving}
        onClose={() => setLeaving(false)}
        title="Вийти з гри?"
        actions={
          <>
            <Button onClick={() => setLeaving(false)}>Грати далі</Button>
            <Button variant="outline" onClick={onExit}>
              Вийти
            </Button>
          </>
        }
      >
        <p>Гру доведеться почати спочатку.</p>
      </Modal>
    </main>
  )
}

function Result({
  session,
  onRestart,
  onExit,
}: {
  session: Session
  onRestart: () => void
  onExit: () => void
}) {
  const { total, correct, wrong, skipped, ms } = summary(session)
  const mistakes = session.answers.flatMap((answer, i) =>
    answer.correct ? [] : [{ answer, question: session.questions[i] }],
  )
  const numbers = [
    ['Правильно', `${correct} з ${total}`],
    ['Помилки', wrong],
    ...(skipped > 0 ? [['Без відповіді', skipped]] : []),
    ['Час', formatTime(ms)],
  ]
  return (
    <Screen>
      <Heading>
        {session.lives === 0 ? 'Життя скінчилися' : 'Гру пройдено!'}
      </Heading>
      <dl className="mt-5 grid grid-cols-2 gap-3">
        {numbers.map(([name, value]) => (
          <div key={name} className="rounded-10 bg-paper px-4 py-3">
            <dt className="text-label text-dim">{name}</dt>
            <dd className="font-heading text-h3">{value}</dd>
          </div>
        ))}
      </dl>
      {mistakes.length > 0 && (
        <section aria-labelledby="mistakes" className="mt-6">
          <h2 id="mistakes" className="text-h3">
            Що повторити
          </h2>
          <ul className="mt-3 divide-y-2 divide-line">
            {mistakes.map(({ answer, question }) => (
              <li key={question.id} className="py-3 wrap-anywhere">
                <p className="font-bold">
                  <MathText>{question.text}</MathText>
                </p>
                <p>
                  Ваша відповідь:{' '}
                  <MathText>
                    {question.options.find(({ id }) => id === answer.optionId)
                      ?.text ?? ''}
                  </MathText>
                  . Правильна:{' '}
                  <b>
                    <MathText>{correctOption(question)?.text ?? ''}</MathText>
                  </b>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={onRestart}>Ще раз</Button>
        <Button variant="outline" onClick={onExit}>
          Вийти
        </Button>
      </div>
    </Screen>
  )
}
