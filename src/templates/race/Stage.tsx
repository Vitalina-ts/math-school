import { useEffect, useState, type CSSProperties } from 'react'
import { MathText } from '../../math/MathText'
import { visibleLength } from '../../math/parseMath'
import { useFit } from '../../math/useFit'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { useClock } from '../../ui/useClock'
import { useSize } from '../../ui/useSize'
import type { StageProps } from '../template'
import {
  carSize,
  guardMs,
  inset,
  motionMs,
  planRace,
  planScene,
  shownLead,
  type Layout,
} from './layout'
import { boxStyle, Car, carColors, Gauge, Road, rivalColors } from './parts'
import {
  nitroMark,
  nitroPossible,
  raceAt,
  readRules,
  streakForNitro,
  trackShare,
  type Race as RaceState,
} from './race'

/** Розмір спільний для всіх кнопок: інакше довша відповідь вирізнялася б. */
function textStyle(longest: number, { buttons }: Layout) {
  const short = longest <= 6
  const width = Math.min(...buttons.map((one) => one.width)) - inset.x
  const height = buttons[0].height - inset.y
  const byWidth = width / (longest * (short ? 0.78 : 0.56))
  return {
    className: short ? 'font-heading font-bold' : 'font-semibold',
    size: Math.max(14, Math.min(height * 0.55, byWidth, 34)),
    // Дріб удвічі вищий за рядок, а цифри в ньому менші за шрифт.
    formula: Math.max(14, Math.min(height * 0.62, byWidth * 1.3, 38)),
  }
}

const names = ['червону', 'зелену']
const actors = ['Червона', 'Зелена']

/** Що змінилося на трасі — словами для зчитувача. Номера місця немає. */
function changes(before: RaceState, after: RaceState) {
  return [
    ...(after.you.charged && (!before.you.charged || after.you.boosted)
      ? ['Нітро заряджено.']
      : []),
    ...after.rivals.flatMap((rival, i) => {
      const was = before.you.distance >= before.rivals[i]
      const now = after.you.distance >= rival
      if (was === now) return []
      return now
        ? [`Ви випередили ${names[i]} машину.`]
        : [`${actors[i]} машина випередила вас.`]
    }),
  ].join(' ')
}

export function Stage({
  questionId,
  choices,
  speed,
  still,
  paused,
  answered,
  progress,
  history,
  settings,
  onAnswer,
  onSettled,
}: StageProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  useFit(ref, questionId)
  const rules = readRules(settings)
  const { total } = progress
  const before = raceAt(answered ? history.slice(0, -1) : history, total, rules)
  const after = raceAt(history, total, rules)

  // Намір належить завданню. Чи є заряд, щоразу вирішує історія.
  const [armedFor, setArmedFor] = useState<string>()
  const armed = before.you.charged && armedFor === questionId
  const [readyFor, setReadyFor] = useState<string>()

  const correct = answered?.correct === true
  const length = motionMs(speed, correct)
  const clock = useClock(
    questionId,
    answered !== undefined && !still && !paused,
    length,
  )
  const ms = answered ? (still ? length : clock) : 0
  const done = answered !== undefined && ms >= length
  const moving = answered !== undefined && !done
  const shown = done ? after : before

  useEffect(() => {
    if (done) onSettled(questionId)
  }, [done, questionId, onSettled])

  // Кнопки стоять на місці, тож другий дотик міг би відповісти на нове завдання.
  // Від чужих подій захищає ядро, а це — лише від поспіху.
  const open = !paused && !answered
  const ready = readyFor === questionId
  useEffect(() => {
    if (!open || ready) return
    const timer = setTimeout(() => setReadyFor(questionId), guardMs)
    return () => clearTimeout(timer)
  }, [open, ready, questionId])

  const choose = (choiceId: string) => {
    if (open && ready)
      onAnswer({ questionId, choiceId, ...(armed && { mark: nitroMark }) })
  }
  const toggle = () => {
    if (open && ready && before.you.charged)
      setArmedFor(armed ? undefined : questionId)
  }

  // Без списку залежностей: рішення завжди за останнім станом нітро.
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      const { key, code, target } = event
      // На кнопці пробіл натискає саме її.
      const onButton =
        target instanceof Element && target.closest('button, a') !== null
      if (/^[1-9]$/.test(key)) {
        const choice = choices[+key - 1]
        if (choice) choose(choice.id)
      } else if (code === 'KeyN' || (code === 'Space' && !onButton)) {
        event.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  return (
    <div
      ref={ref}
      data-race
      data-moving={moving ? '' : undefined}
      data-ready={open && ready ? '' : undefined}
      className="absolute inset-0 overflow-hidden bg-panel text-white"
    >
      {size && renderRace(size.width, size.height)}
      <p role="status" className="sr-only">
        {done && changes(before, after)}
      </p>
    </div>
  )

  function renderRace(width: number, height: number) {
    const plan = planRace(width, height, choices.length)
    const scene = planScene(plan.scene)
    const text = textStyle(
      Math.max(...choices.map((choice) => visibleLength(choice.text))),
      plan,
    )
    const part = moving ? ms / length : 1
    // Плавний початок і кінець, проміжні відстані лише для малюнка.
    const eased = part * part * (3 - 2 * part)
    const from = moving ? before : shown
    const to = moving ? after : shown
    const mix = (a: number, b: number) => a + (b - a) * eased
    const way = mix(from.you.distance, to.you.distance)
    const ways = to.rivals.map((rival, i) => mix(from.rivals[i], rival))
    const push = moving ? Math.sin(Math.PI * part) : 0

    const car = {
      width: carSize.width * scene.scale,
      height: carSize.height * scene.scale,
    }
    const free = plan.scene.width - car.width - 16
    const laneY = (lane: number) =>
      scene.road + scene.lane * (lane + 0.5) - car.height * 0.56
    const places = [
      {
        color: 'blue' as const,
        way,
        x: 8 + free * (0.5 + (correct ? push * 0.07 : push * -0.05)),
        lane: 1,
      },
      ...ways.map((rival, i) => ({
        color: rivalColors[i],
        way: rival,
        x: 8 + free * (0.5 + shownLead(rival - way)),
        lane: i * 2,
      })),
    ]
    const kmh = !answered || (done && !still) ? 128 : correct ? 152 : 70
    const nitro = nitroPossible(rules, total)
    const strip = { from: 14, to: plan.scene.width - 22 }
    const along = (distance: number) =>
      strip.from + (strip.to - strip.from) * trackShare(distance, total)

    return (
      <>
        <div
          aria-hidden="true"
          data-scene
          className="absolute overflow-hidden bg-city-sky"
          style={boxStyle(plan.scene)}
        >
          <Road
            top={scene.road}
            lane={scene.lane}
            city={scene.city}
            cityTop={scene.strip}
            moving={!still}
            paused={paused}
          />
          <svg
            width={plan.scene.width}
            height={plan.scene.height}
            className="absolute inset-0"
          >
            <g strokeWidth="6" strokeLinecap="round" className="text-on-sky">
              <path
                d={`M${strip.from} 15H${strip.to}`}
                stroke="currentColor"
                opacity=".35"
              />
              <path d={`M${strip.from} 15H${along(way)}`} stroke="#2540cf" />
              <path
                d={`M${strip.to} 22V3`}
                stroke="currentColor"
                strokeWidth="2.5"
              />
              <path d={`M${strip.to} 3h14v9h-14z`} fill="currentColor" />
            </g>
            {/* Учень останнім, щоб його позначку не закривали. */}
            {[...places].reverse().map(({ color, way }) => (
              <circle
                key={color}
                data-way={way}
                data-who={color}
                cx={along(way)}
                cy="15"
                r={color === 'blue' ? 8 : 6}
                fill={carColors[color]}
                stroke="#fff"
                strokeWidth="2.5"
              />
            ))}
            {places.map(({ color, x, lane }) => {
              const you = color === 'blue'
              const skid = you && moving && !correct
              return (
                <g
                  key={color}
                  data-car={color}
                  transform={`translate(${x} ${laneY(lane)})`}
                >
                  {you && moving && correct && (
                    <path
                      d={`M-8 ${car.height * 0.3}h-46M-14 ${car.height * 0.5}h-64M-6 ${car.height * 0.72}h-40`}
                      stroke="#fff"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  )}
                  {you && moving && after.you.boosted && correct && (
                    <path
                      data-flame
                      d={`M2 ${car.height * 0.52}l${-car.width * 0.42} ${car.height * 0.13} ${car.width * 0.42} ${car.height * 0.1}z`}
                      fill="#ffd23f"
                    />
                  )}
                  {skid && (
                    <path
                      d={`M${car.width * 0.2} ${car.height * 0.96}q${-car.width * 0.3} ${car.height * 0.14} ${-car.width * 0.7} 0`}
                      fill="none"
                      stroke="#fff"
                      strokeWidth="3"
                      strokeDasharray="10 7"
                      opacity=".6"
                    />
                  )}
                  <g
                    transform={`scale(${scene.scale}) rotate(${skid ? -9 * push : 0} 72 40)`}
                  >
                    <Car color={color} turning={!still} paused={paused} />
                  </g>
                  {you && (
                    <text
                      x={moving && correct ? car.width + 6 : -6}
                      y={car.height * 0.62}
                      textAnchor={moving && correct ? 'start' : 'end'}
                      fontSize="14"
                      fontWeight="700"
                      fill="#ffd23f"
                    >
                      {moving && correct ? '◂ Ви' : 'Ви ▸'}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>

        <div
          className={`absolute flex items-center gap-2 text-sm leading-tight font-semibold ${plan.kind === 'side' ? 'pl-3' : plan.kind === 'grid' ? '' : plan.gauge ? 'flex-col justify-center pb-2 text-center' : 'justify-center'}`}
          style={boxStyle(plan.status)}
        >
          {plan.gauge && <Gauge kmh={kmh} />}
          <div
            className={
              plan.kind === 'row' && !plan.gauge
                ? 'flex gap-3 whitespace-nowrap'
                : ''
            }
          >
            {rules.place && rules.rivals.length > 0 && (
              <p data-place>
                Місце{' '}
                <span className="whitespace-nowrap">
                  {shown.place} з {rules.rivals.length + 1}
                </span>
              </p>
            )}
            {plan.kind !== 'side' && <p aria-hidden="true">{kmh} км/год</p>}
          </div>
        </div>

        {nitro && (
          <div
            data-nitro={shown.you.charged ? 'charged' : shown.you.streak}
            className="absolute"
            style={boxStyle(plan.nitro)}
          >
            <div className="grid h-full [&>button]:px-2">
              <Button
                variant={shown.you.charged ? 'accent' : 'outline'}
                aria-disabled={!shown.you.charged || !open}
                aria-pressed={shown.you.charged ? armed : undefined}
                onClick={toggle}
              >
                {armed && open && <Icon name="check" />}
                {armed && open
                  ? 'Нітро ввімкнено'
                  : shown.you.charged
                    ? 'Нітро!'
                    : `Нітро ${shown.you.streak} з ${streakForNitro}`}
              </Button>
            </div>
            {plan.kind === 'row' && (
              <div aria-hidden="true" className="mt-2 flex gap-1.5">
                {Array.from({ length: streakForNitro }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2 flex-1 rounded-full ${shown.you.charged || i < shown.you.streak ? 'bg-[#ffd23f]' : 'bg-[#6b7199]'}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {choices.map(({ id, text: value }, i) => {
          const picked = id === answered?.choiceId
          const mark = picked
            ? correct
              ? 'check'
              : 'x'
            : done && id === answered?.correctId
              ? 'check'
              : undefined
          return (
            <button
              key={`${questionId}-${id}`}
              type="button"
              data-answer={i + 1}
              disabled={!open}
              onClick={() => choose(id)}
              className={`absolute touch-manipulation rounded-[10px] border-[2.5px] bg-white px-1.5 py-1 text-navy outline-white ${open ? 'cursor-pointer' : 'cursor-default'} ${mark === 'check' ? 'border-[#1b6f49] ring-3 ring-[#1b6f49]' : mark === 'x' ? 'border-[#b3202a] ring-3 ring-[#b3202a]' : 'border-navy'}`}
              style={boxStyle(plan.buttons[i])}
            >
              <span className="sr-only">Відповідь {i + 1}: </span>
              <span
                data-fit
                className={`grid size-full place-items-center leading-tight wrap-anywhere [&_.katex]:text-(length:--formula)! ${text.className}`}
                style={
                  {
                    fontSize: `calc(${text.size}px * var(--fit, 1))`,
                    '--formula': `calc(${text.formula}px * var(--fit, 1))`,
                  } as CSSProperties
                }
              >
                <span className="max-w-full">
                  <MathText>{value}</MathText>
                </span>
              </span>
              {plan.kind === 'row' && (
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 -left-2 hidden size-6 place-items-center rounded-full border-2 border-navy bg-white text-xs font-semibold pointer-fine:grid"
                >
                  {i + 1}
                </span>
              )}
              {mark && (
                <span
                  data-mark={mark}
                  className={`absolute -top-2.5 -right-1.5 grid size-7 place-items-center rounded-full border-2 border-white text-white ${mark === 'x' ? 'bg-[#b3202a]' : 'bg-[#1b6f49]'}`}
                >
                  <Icon name={mark} />
                </span>
              )}
            </button>
          )
        })}
      </>
    )
  }
}
