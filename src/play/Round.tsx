import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { correctOption, type Game, type TemplateSettings } from '../engine/game'
import {
  mistakesOnly,
  startSession,
  stepTurn,
  summary,
} from '../engine/session'
import { MathText } from '../math/MathText'
import { visibleLength } from '../math/parseMath'
import type { Past, StageProps, Template } from '../templates/template'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ScrollBox } from '../ui/ScrollBox'
import { Feedback } from './Feedback'
import { FinaleScreen } from './FinaleScreen'
import { Hud } from './Hud'
import { Result } from './Result'

/** Скільки видно «Правильно!» перед наступним завданням. */
const praiseMs = 1100
/** Те саме, якщо перед цим учень уже бачив рух у полі. */
const praiseAfterMotionMs = 600
/** Довшу умову показуємо меншими літерами. */
const shortQuestion = 14
const longQuestion = 60

const questionSize = (length: number) =>
  length > longQuestion
    ? 'font-sans text-lg sm:text-2xl short:text-base'
    : length > shortQuestion
      ? 'text-2xl sm:text-3xl short:text-xl'
      : 'text-4xl sm:text-[3.25rem] short:text-2xl'

type RoundProps = {
  /** Номер проходження: з ним звіряємо кожну відповідь. */
  run: number
  game: Game
  template: Template
  still: boolean
  settings: TemplateSettings
  onRestart: () => void
  onRepeat: (mistakes: Game) => void
  onExit: () => void
}

/** Одне проходження: завдання, пауза, розбір відповіді й підсумок. */
export function Round({
  run,
  game,
  template,
  still,
  settings: templateSettings,
  onRestart,
  onRepeat,
  onExit,
}: RoundProps) {
  const [session, dispatch] = useReducer(stepTurn, undefined, () =>
    startSession(game, Date.now(), Math.random, run),
  )
  const [background, setBackground] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [finaleOver, setFinaleOver] = useState(false)
  const [hintFor, setHintFor] = useState<string>()
  const questionRef = useRef<HTMLHeadingElement>(null)

  const { phase, index } = session
  const { settings } = game
  const question = session.questions[index]
  const answer = phase === 'answered' ? session.answers[index] : undefined
  const stopped = session.pausedAt !== undefined
  const settled = !template.animatesAnswer || session.settled === true

  // Шаблон не отримує позначки «правильно»: підказати її він не може.
  const choices = useMemo(
    () => question.options.map(({ id, text }) => ({ id, text })),
    [question],
  )

  const history = useMemo(
    () =>
      session.answers.map(({ correct, mark }): Past => ({
        correct,
        ...(mark !== undefined && { mark }),
      })),
    [session.answers],
  )

  const handleAnswer = useCallback(
    ({ questionId, choiceId, mark }: Parameters<StageProps['onAnswer']>[0]) => {
      if (document.hidden) return
      dispatch({
        turn: { run, questionId },
        action: { type: 'answer', optionId: choiceId, at: Date.now(), mark },
      })
    },
    [run],
  )
  // Запізнілий кінець руху чужого завдання ядро відкине так само, як відповідь.
  const handleSettled = useCallback(
    (questionId: string) =>
      dispatch({ turn: { run, questionId }, action: { type: 'settle' } }),
    [run],
  )
  const next = useCallback(() => {
    if (document.hidden) return
    dispatch({
      turn: { run, questionId: question.id },
      action: { type: 'next' },
    })
  }, [run, question.id])
  const pause = useCallback(
    () => dispatch({ action: { type: 'pause', at: Date.now() } }),
    [],
  )
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        setBackground(true)
        pause()
      }
    }
    document.addEventListener('visibilitychange', hide)
    hide()
    return () => document.removeEventListener('visibilitychange', hide)
  }, [pause])
  const resume = () => {
    if (document.hidden) return
    setLeaving(false)
    setBackground(false)
    dispatch({ action: { type: 'resume', at: Date.now() } })
  }

  // Esc — пауза в усіх іграх. 1–4 — відповідь, якщо шаблон не має власних клавіш.
  const digitsAnswer = template.keys === undefined
  useEffect(() => {
    if (stopped || phase === 'finished') return
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.key === 'Escape') {
        event.preventDefault()
        pause()
        return
      }
      if (!digitsAnswer) return
      const choice = /^[1-9]$/.test(event.key) && choices[+event.key - 1]
      if (choice) handleAnswer({ questionId: question.id, choiceId: choice.id })
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [stopped, phase, choices, question.id, digitsAnswer, handleAnswer, pause])

  // Таймер зникає разом із ходом: пауза, вихід чи нове завдання його скасовують.
  const praise = answer?.correct === true && settled && !stopped
  useEffect(() => {
    if (!praise) return
    const timer = setTimeout(
      next,
      template.animatesAnswer ? praiseAfterMotionMs : praiseMs,
    )
    return () => clearTimeout(timer)
  }, [praise, next, template.animatesAnswer])

  useEffect(() => {
    questionRef.current?.focus()
  }, [index])

  const pauseDialog = (
    <Modal
      open={stopped}
      onClose={() => {
        if (!background) resume()
      }}
      title={leaving ? 'Вийти з гри?' : 'Пауза'}
      actions={
        <>
          <Button autoFocus onClick={resume}>
            {background ? 'Продовжити' : 'Грати далі'}
          </Button>
          <Button variant="outline" onClick={onExit}>
            {leaving ? 'Вийти' : 'Вийти з гри'}
          </Button>
        </>
      }
    >
      <p>
        {leaving
          ? 'Гру доведеться почати спочатку.'
          : 'Час зупинено. Якщо вийти, гру доведеться почати спочатку.'}
      </p>
    </Modal>
  )

  if (phase === 'finished') {
    const answers = session.answers.flatMap(({ correct }, i) =>
      correct ? [correctOption(session.questions[i])?.text ?? ''] : [],
    )
    if (
      template.finale &&
      !finaleOver &&
      session.lives > 0 &&
      answers.length > 0
    )
      return (
        <>
          <FinaleScreen
            finale={template.finale}
            still={still}
            answers={answers}
            history={history}
            total={session.questions.length}
            gameTitle={game.title}
            settings={templateSettings}
            paused={stopped}
            onDone={() => {
              if (!stopped && !document.hidden) setFinaleOver(true)
            }}
          />
          {pauseDialog}
        </>
      )
    return (
      <Result
        game={game}
        session={session}
        onRestart={onRestart}
        onRepeat={() => onRepeat(mistakesOnly(game, session))}
        onExit={onExit}
      />
    )
  }

  const hintOpen = hintFor === question.id
  const hasHint = settings.hints && question.hint
  const { Stage } = template
  return (
    <main
      data-game-paused={stopped && background ? true : undefined}
      className="flex min-h-dvh flex-col bg-sky text-on-sky short:grid short:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] short:grid-rows-[auto_auto_1fr]"
    >
      <title>{`${game.title} · Math Studio`}</title>
      <Hud
        title={game.title}
        current={index + 1}
        total={session.questions.length}
        lives={session.lives}
        maxLives={settings.lives}
        endless={session.endless}
        hintOpen={hasHint ? hintOpen : undefined}
        onHint={() => setHintFor(hintOpen ? undefined : question.id)}
        onPause={pause}
        onExit={() => {
          pause()
          setLeaving(true)
        }}
      />

      <div className="px-4 pt-4 pb-2 text-center sm:pt-6 short:flex short:flex-wrap short:items-center short:justify-center short:gap-x-4 short:py-1">
        <h1
          ref={questionRef}
          tabIndex={-1}
          className={`max-w-full min-w-0 outline-none ${questionSize(
            visibleLength(question.text),
          )} sm:leading-tight`}
        >
          <ScrollBox className="overflow-y-hidden py-0.5">
            <MathText>{question.text}</MathText>
          </ScrollBox>
        </h1>
        <p role="status" className="text-lg font-semibold">
          {hasHint && hintOpen && (
            <span className="mt-2 inline-block max-w-full rounded-[9px] bg-card px-4 py-2 text-ink short:mt-0">
              <span className="sr-only">Підказка: </span>
              <ScrollBox className="max-h-[30dvh]">
                <MathText>{question.hint ?? ''}</MathText>
              </ScrollBox>
            </span>
          )}
        </p>
      </div>

      <div
        className={`relative grid flex-1 place-items-center short:col-span-2 short:row-start-3 short:min-h-52 ${answer?.correct === false ? 'min-h-75' : 'min-h-80'}`}
      >
        <Suspense fallback={<p role="status">Завантаження…</p>}>
          <Stage
            questionId={question.id}
            choices={choices}
            speed={settings.speed}
            still={still}
            paused={stopped}
            answered={
              answer && {
                choiceId: answer.optionId,
                correct: answer.correct,
                correctId: correctOption(question)?.id ?? '',
              }
            }
            progress={{
              answered: session.answers.length,
              correct: summary(session).correct,
              total: session.questions.length,
            }}
            history={history}
            settings={templateSettings}
            onAnswer={handleAnswer}
            onSettled={handleSettled}
          />
        </Suspense>
      </div>
      <Feedback
        rule={template.rule}
        question={question}
        correct={answer?.correct}
        settled={settled}
        explain={settings.explanations}
        livesOver={session.lives === 0}
        last={session.endedAt !== undefined}
        onNext={next}
      />

      {pauseDialog}
    </main>
  )
}
