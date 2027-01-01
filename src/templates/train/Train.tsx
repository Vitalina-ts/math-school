import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { MathText } from '../../math/MathText'
import { visibleLength } from '../../math/parseMath'
import { useFit } from '../../math/useFit'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import type { StageProps } from '../template'
import { Consist, type Coupled } from './Consist'
import { Loco, onRails, Rail, Wagon, wagonFull } from './parts'
import { useClock } from '../../ui/useClock'
import { useSize } from '../../ui/useSize'
import {
  locoSize,
  motionMs,
  placeTrain,
  planYard,
  railPath,
  scheduleSeconds,
  type Yard,
} from './yard'

/** Розмір спільний для всіх вагонів: інакше довша відповідь вирізнялася б. */
function textStyle(longest: number, { wagon }: Yard) {
  const short = longest <= 6
  const byWidth = (wagon.width - 18) / (longest * (short ? 0.78 : 0.56))
  return {
    className: short ? 'font-heading font-bold' : 'font-semibold',
    size: Math.max(14, Math.min(wagon.height * 0.56, byWidth, 34)),
    // Дріб удвічі вищий за рядок, а цифри в ньому менші за шрифт.
    formula: Math.max(14, Math.min(wagon.height * 0.62, byWidth * 1.3, 38)),
  }
}

/** Відлік розкладу. Запізнення нічого не забирає, лише не дає прапорця. */
function Countdown({
  questionId,
  running,
  seconds,
  onLate,
}: {
  questionId: string
  running: boolean
  seconds: number
  onLate: (questionId: string) => void
}) {
  const left = seconds - useClock(questionId, running, seconds * 1000) / 1000
  const late = left <= 0
  useEffect(() => {
    if (late) onLate(questionId)
  }, [late, onLate, questionId])
  return (
    <p
      role="timer"
      className="absolute top-1 right-2 z-1 rounded-[9px] bg-card px-3 py-1 text-sm font-semibold text-ink sm:right-6"
    >
      {late ? 'Можна не поспішати' : `Відправлення: ${Math.ceil(left)} с`}
    </p>
  )
}

export function Train({
  questionId,
  choices,
  speed,
  still,
  paused,
  answered,
  settings,
  onAnswer,
  onSettled,
}: StageProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  useFit(ref, questionId)
  const radios = useRef(new Map<string, HTMLInputElement>())
  // Вибір належить завданню, тож на нове не переходить.
  const [chosen, setChosen] = useState<{ questionId: string; id: string }>()
  const [nudged, setNudged] = useState<string>()
  const [lateFor, setLateFor] = useState<string>()
  const [wagons, setWagons] = useState<Coupled[]>([])

  const chosenId =
    answered?.choiceId ??
    (chosen?.questionId === questionId ? chosen.id : undefined)
  const place = choices.findIndex(({ id }) => id === chosenId)
  const total = motionMs(speed)
  const clock = useClock(
    questionId,
    answered !== undefined && !still && !paused,
    total,
  )
  const ms = answered ? (still ? total : clock) : 0
  const done = answered !== undefined && ms >= total
  const correct = answered?.correct === true
  const onTime = settings.schedule === true && lateFor !== questionId

  // Вагон стає частиною складу, щойно рух завершено, і лише раз.
  if (done && correct && wagons.at(-1)?.questionId !== questionId)
    setWagons([...wagons, { questionId, place, onTime }])

  // Лише тепер плеєр може йти далі.
  useEffect(() => {
    if (done) onSettled(questionId)
  }, [done, questionId, onSettled])

  const choose = useCallback(
    (id: string) => {
      setChosen({ questionId, id })
      radios.current.get(id)?.focus({ preventScroll: true })
    },
    [questionId],
  )
  const couple = useCallback(() => {
    if (chosenId === undefined) setNudged(questionId)
    else onAnswer({ questionId, choiceId: chosenId })
  }, [chosenId, onAnswer, questionId])

  const open = !paused && !answered
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      const { key, target } = event
      if (/^[1-9]$/.test(key)) {
        const choice = choices[+key - 1]
        if (choice) choose(choice.id)
      } else if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault()
        const move = key === 'ArrowDown' ? 1 : -1
        const from = place < 0 && move < 0 ? 0 : place
        choose(choices[(from + move + choices.length) % choices.length].id)
      } else if (
        key === 'Enter' &&
        // На кнопці Enter натискає саме її.
        !(target instanceof Element && target.closest('button, a'))
      ) {
        event.preventDefault()
        couple()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, choices, place, choose, couple])

  return (
    <div
      ref={ref}
      data-moving={answered && !done ? '' : undefined}
      className="absolute inset-0 overflow-hidden bg-grass"
    >
      {size && renderYard(size.width, size.height)}
    </div>
  )

  function renderYard(width: number, height: number) {
    // Після розбору помилки кнопка вже не потрібна, а місця стало менше.
    const controls = !(done && !correct)
    const yard = planYard(width, height, choices.length, controls)
    const { wagon, loco, kind } = yard
    const flat = kind === 'flat'
    const coupled = wagons.length - (done && correct ? 1 : 0)
    const train = placeTrain(
      yard,
      Math.max(place, 0),
      coupled,
      ms,
      speed,
      correct,
    )
    const text = textStyle(
      Math.max(...choices.map((choice) => visibleLength(choice.text))),
      yard,
    )
    const full = wagonFull(yard)
    const face = (value: string) => (
      <span
        className={`leading-tight wrap-anywhere [&_.katex]:text-(length:--formula)! ${text.className}`}
        style={
          {
            fontSize: `calc(${text.size}px * var(--fit, 1))`,
            '--formula': `calc(${text.formula}px * var(--fit, 1))`,
          } as CSSProperties
        }
      >
        <MathText>{value}</MathText>
      </span>
    )

    return (
      <>
        <svg
          aria-hidden="true"
          width={width}
          height={height}
          className="absolute inset-0"
        >
          {choices.map(
            ({ id }, i) =>
              i !== place && <Rail key={id} d={railPath(yard, i)} />,
          )}
          {place >= 0 && <Rail d={railPath(yard, place)} lit />}
          {kind === 'wide' &&
            choices.map(({ id }, i) => (
              <g key={id} className="stroke-on-sky" strokeWidth="2.500">
                <path
                  d={`M${yard.curve.from - 14} ${yard.rails[i] - 10}v-26`}
                />
                <circle
                  cx={yard.curve.from - 14}
                  cy={yard.rails[i] - 42}
                  r="7"
                  className={i === place ? 'fill-[#ffd23f]' : 'fill-border'}
                />
              </g>
            ))}
        </svg>

        <fieldset disabled={!!answered} className="contents">
          <legend className="sr-only">Колії з вагонами</legend>
          {choices.map(({ id, text: value }, i) => {
            const picked = i === place
            const mark =
              !done || correct
                ? undefined
                : picked
                  ? 'x'
                  : id === answered?.correctId
                    ? 'check'
                    : undefined
            return (
              <label
                key={`${questionId}-${id}`}
                data-track={i + 1}
                className={`absolute left-0 touch-manipulation ${answered ? '' : 'cursor-pointer'}`}
                style={{
                  top: yard.rails[i] - yard.rowHeight + (flat ? 5 : 9),
                  width: yard.curve.from,
                  height: yard.rowHeight,
                }}
              >
                <input
                  ref={(element) => {
                    if (element) radios.current.set(id, element)
                    else radios.current.delete(id)
                  }}
                  type="radio"
                  name={`track-${questionId}`}
                  checked={picked}
                  onChange={() => setChosen({ questionId, id })}
                  className="peer sr-only top-1/2 left-4"
                />
                <span className="sr-only">Колія {i + 1}: </span>
                <span
                  className="absolute top-0 left-0 block rounded-lg outline-offset-3 outline-on-sky peer-focus-visible:outline-3"
                  style={{
                    ...onRails(
                      picked && answered
                        ? train.picked
                        : {
                            x: wagon.x + wagon.width / 2,
                            y: yard.rails[i],
                            angle: 0,
                            opacity: 1,
                          },
                      wagon.width,
                      full,
                    ),
                    // Рядок стоїть не на початку поля, а вагон рахуємо від нього.
                    marginTop: -(
                      yard.rails[i] -
                      yard.rowHeight +
                      (flat ? 5 : 9)
                    ),
                  }}
                >
                  <span
                    className={`absolute inset-0 block ${still ? '' : 'animate-[wagon-arrive_.45s_ease-out]'}`}
                    style={{
                      animationPlayState: paused ? 'paused' : 'running',
                    }}
                  >
                    <Wagon
                      place={i}
                      yard={yard}
                      number={picked && train.hooked ? coupled : undefined}
                      onTime={onTime}
                    >
                      {face(value)}
                      {kind === 'wide' && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 left-2 hidden text-sm font-semibold pointer-fine:block"
                        >
                          {i + 1}
                        </span>
                      )}
                    </Wagon>
                  </span>
                  {mark && (
                    <span
                      className={`absolute -top-1 -right-2 grid size-8 place-items-center rounded-full border-2 border-white text-white ${mark === 'x' ? 'bg-[#b3202a]' : 'bg-[#1b6f49]'}`}
                    >
                      <Icon name={mark} />
                    </span>
                  )}
                </span>
              </label>
            )
          })}
        </fieldset>

        <div aria-hidden="true" className="pointer-events-none text-on-sky">
          {train.cars.map((car, i) => {
            const number = coupled - 1 - (train.cars.length - 1 - i)
            const { place: color, onTime: flag } = wagons[number]
            return (
              <span
                key={number}
                className="absolute top-0 left-0 block"
                style={onRails(car, wagon.width, full)}
              >
                <Wagon
                  place={color}
                  yard={yard}
                  number={number}
                  onTime={flag}
                />
              </span>
            )
          })}
          <span
            // На телефоні паровоз щоразу повертається по наступний вагон.
            key={yard.shown === 0 ? questionId : 'loco'}
            data-loco
            className="absolute top-0 left-0 block"
            style={onRails(
              train.loco,
              loco.width,
              locoSize.height * loco.scale,
            )}
          >
            <span
              className={`block size-full ${yard.shown === 0 && wagons.length > 0 && !still ? 'animate-[loco-return_.45s_ease-out]' : ''}`}
              style={{ animationPlayState: paused ? 'paused' : 'running' }}
            >
              <Loco steam={train.moving} />
            </span>
          </span>
        </div>

        {settings.schedule === true && (
          <Countdown
            questionId={questionId}
            running={open}
            seconds={scheduleSeconds[speed]}
            onLate={setLateFor}
          />
        )}

        {controls && (
          <div
            className={
              flat
                ? 'absolute right-3 bottom-1.5 grid w-40'
                : 'absolute inset-x-0 bottom-0 mx-auto grid max-w-310 gap-1.5 px-3 pb-2.5 sm:flex sm:items-center sm:justify-between sm:px-14 sm:pb-4'
            }
          >
            {!flat && <Consist wagons={wagons} max={kind === 'wide' ? 9 : 7} />}
            <div className={`grid ${flat ? '' : 'sm:min-w-56'}`}>
              <Button
                variant={place < 0 || answered ? 'outline' : 'accent'}
                aria-disabled={place < 0 || !!answered}
                onClick={couple}
              >
                {place >= 0
                  ? 'Зчепити'
                  : nudged === questionId
                    ? 'Спершу оберіть колію'
                    : 'Оберіть колію'}
              </Button>
            </div>
          </div>
        )}
        <p role="status" className="sr-only">
          {nudged === questionId && place < 0 && 'Спершу оберіть колію'}
        </p>
      </>
    )
  }
}
