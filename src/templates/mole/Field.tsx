import { useEffect, useMemo, useState } from 'react'
import { visibleLength } from '../../math/parseMath'
import { Button } from '../../ui/Button'
import { useClock } from '../../ui/useClock'
import { useGuard } from '../../ui/useGuard'
import type { StageProps } from '../template'
import {
  heightAt,
  lengths,
  resultMs,
  shuffled,
  signsOut,
  turnAt,
} from './burrows'
import { moleScale, type Layout } from './layout'
import { Carrot, Crate, Digging, Hole, Mole, Net, Paws, Sign } from './parts'
import { useSignSize } from './useSignSize'
import { useStand } from './useStand'

/** Частка відрізка від from до to, плавно з обох боків. */
function between(part: number, from: number, to: number) {
  const at = Math.max(0, Math.min(1, (part - from) / (to - from)))
  return at * at * (3 - 2 * at)
}

/**
 * Хід одного завдання. Стан — порядок появи й номер виходу; решту рахує
 * burrows.ts. Відповідь іде ядру в мить вибору, сачок — лише малюнок.
 */
export function Field({
  questionId,
  choices,
  speed,
  still,
  paused,
  answered,
  progress,
  onAnswer,
  onSettled,
  crowd,
  width,
  height,
  plan,
}: StageProps & {
  /** Скільки кротів виходить разом. undefined — таблички лишаються. */
  crowd: number | undefined
  width: number
  height: number
  plan: Layout
}) {
  const count = choices.length
  const [order] = useState(() => shuffled(count, Math.random))
  const [turn, setTurn] = useState(0)
  const texts = useMemo(() => choices.map(({ text }) => text), [choices])
  const letters = useSignSize(texts, plan.text.width, plan.text.height)

  const { move, stand } = lengths(
    crowd,
    turn,
    count,
    speed,
    Math.max(...texts.map(visibleLength)),
  )
  const open = !paused && !answered
  const running = open && !still
  const moved = useClock(String(turn), running, move)
  const moving = !still && moved < move
  const part = moved / move
  useStand(turn, running && !moving, stand, () => setTurn(turn + 1))

  // Відповідь зупиняє кротів там, де вони є: далі рух іде від цього місця.
  const correct = answered?.correct === true
  const length = resultMs(speed, correct)
  const clock = useClock('result', !!answered && !still && !paused, length)
  const result = answered ? (still ? 1 : clock / length) : 0
  const done = result === 1
  useEffect(() => {
    if (done) onSettled(questionId)
  }, [done, questionId, onSettled])

  const out = signsOut(crowd, turn, part)
  const shown = turnAt(order, crowd, out ? turn : turn - 1).shown
  const up = out ? turnAt(order, crowd, turn).up : []
  const stateOf = (hole: number) => {
    const { id } = choices[hole]
    if (still || id === answered?.choiceId) return 'open'
    if (done && id === answered?.correctId) return 'open'
    if (!shown.includes(hole)) return 'none'
    return crowd === undefined || up.includes(hole) ? 'open' : 'hidden'
  }

  const ready = useGuard(questionId, open)
  const choose = (hole: number) => {
    if (ready && stateOf(hole) !== 'none')
      onAnswer({ questionId, choiceId: choices[hole].id })
  }
  const turns = crowd !== undefined
  // Доки кроти рухаються, кнопка чекає: інакше проскочила б непоказаних.
  const canTurn = ready && turns && !moving
  const nextTurn = () => {
    if (canTurn) setTurn(turn + 1)
  }

  // Без списку залежностей: рішення завжди за останнім станом нір.
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      const { key, code, target } = event
      // На кнопці пробіл натискає саме її.
      const onButton =
        target instanceof Element && target.closest('button, a') !== null
      if (/^[1-9]$/.test(key)) {
        if (choices[+key - 1]) choose(+key - 1)
      } else if (
        turns &&
        (code === 'KeyN' || (code === 'Space' && !onButton))
      ) {
        event.preventDefault()
        nextTurn()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  const scale = moleScale(plan)
  const holeWidth = Math.min(plan.sign.width * 0.42, 110)
  const moles = plan.holes.map(({ x, bottom }, hole) => {
    const { id } = choices[hole]
    const picked = id === answered?.choiceId
    const before = still
      ? 1
      : between(heightAt(order, crowd, turn, part, hole), 0, 1)
    const rise = (from: number, to: number) =>
      before + (1 - before) * between(result, from, to)
    const escape = picked && !correct
    return {
      hole,
      x,
      /** Верх таблички. Кріт стоїть трохи нижче, за нею. */
      top: bottom - plan.sign.height,
      state: stateOf(hole),
      picked,
      escape,
      up: escape
        ? rise(0, 0.2) * (1 - between(result, 0.4, 0.7))
        : picked
          ? rise(0, 0.35)
          : id === answered?.correctId
            ? rise(0.6, 1)
            : before,
      aside: escape ? between(result, 0.1, 0.4) * plan.sign.width * 0.3 : 0,
      mood: !picked
        ? ('calm' as const)
        : correct
          ? ('happy' as const)
          : ('sly' as const),
      mark: picked
        ? correct
          ? ('check' as const)
          : ('x' as const)
        : done && id === answered?.correctId
          ? ('check' as const)
          : undefined,
    }
  })
  const chosen = moles.find(({ picked }) => picked)
  const box = plan.head + 8

  return (
    <div
      data-mole-field
      data-turn={turn}
      data-moving={moving && open ? '' : undefined}
      data-result={answered && !done ? '' : undefined}
      data-ready={ready ? '' : undefined}
      className="absolute inset-0"
    >
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        className="absolute inset-0"
      >
        {moles.map(({ hole, x, top, state }) => (
          <g key={hole}>
            <Hole x={x} y={top + 8} radius={holeWidth} />
            {state === 'none' && (
              <g transform={`translate(${x} ${top + 7})`}>
                <Digging moving={!still} paused={paused} />
              </g>
            )}
          </g>
        ))}
      </svg>

      {moles.map(({ hole, x, top, up, aside, mood, escape }) => (
        <div
          key={hole}
          aria-hidden="true"
          data-mole={up > 0 ? 'up' : 'down'}
          data-height={up}
          className="pointer-events-none absolute overflow-hidden"
          style={{
            left: x - plan.sign.width / 2,
            top: top + 8 - box,
            width: plan.sign.width,
            height: box,
          }}
        >
          <svg
            viewBox={`${-plan.sign.width / 2} ${6 - box} ${plan.sign.width} ${box}`}
            width={plan.sign.width}
            height={box}
            className={up > 0 ? '' : 'invisible'}
            style={{
              transform: `translate(${aside}px, ${(1 - up) * box}px)`,
            }}
          >
            <g transform={`scale(${scale})`}>
              <Mole
                mood={mood}
                blinking={!still && !answered}
                paused={paused}
              />
            </g>
            {escape && (
              <g
                transform={`translate(${34 * scale} ${-26 * scale}) rotate(24) scale(${scale * 0.9})`}
              >
                <Carrot />
              </g>
            )}
          </svg>
        </div>
      ))}

      {moles.map(({ hole, x, top, state, mark }) => (
        <button
          key={hole}
          type="button"
          data-hole={hole + 1}
          data-state={state}
          disabled={!!answered || paused}
          aria-disabled={state === 'none' || undefined}
          aria-label={
            state === 'none'
              ? `Нора ${hole + 1}, кріт ще не виходив`
              : state === 'hidden'
                ? `Нора ${hole + 1}, табличку сховано`
                : undefined
          }
          onClick={() => choose(hole)}
          className={`absolute flex touch-manipulation flex-col justify-end rounded-[9px] -outline-offset-3 outline-on-sky ${open && state !== 'none' ? 'cursor-pointer' : 'cursor-default'}`}
          style={{
            left: x - plan.sign.width / 2,
            top: top - plan.head,
            width: plan.sign.width,
            height: plan.head + plan.sign.height,
          }}
        >
          {state !== 'none' && (
            <>
              {state === 'open' && (
                <span className="sr-only">Відповідь {hole + 1}: </span>
              )}
              <span
                className="block w-full"
                style={{ height: plan.sign.height }}
              >
                <Sign
                  number={hole + 1}
                  text={state === 'open' ? choices[hole].text : undefined}
                  mark={mark}
                  size={letters.size}
                  numbers={letters.numbers}
                />
              </span>
            </>
          )}
        </button>
      ))}

      <svg
        aria-hidden="true"
        width={width}
        height={height}
        className="pointer-events-none absolute inset-0"
      >
        {moles.map(
          ({ hole, x, top, up, aside, state }) =>
            up > 0.85 &&
            state !== 'none' && (
              <g
                key={hole}
                transform={`translate(${x + aside} ${top + 6}) scale(${scale})`}
              >
                <Paws />
              </g>
            ),
        )}
        {chosen && (
          <g
            data-net
            opacity={between(result, 0, 0.1)}
            // Держак дивиться до середини поля, щоб його не зрізав край.
            transform={`translate(${chosen.x} ${chosen.top + 6 - (1 - between(result, 0, 0.25)) * 46}) scale(${chosen.x > width / 2 ? -scale : scale} ${scale})`}
          >
            <Net />
          </g>
        )}
        {chosen && correct && result > 0.35 && !done && renderCarrot(chosen)}
      </svg>

      {plan.bar > 0 && (
        <div
          className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4 px-3"
          style={{ height: plan.bar }}
        >
          {!plan.low && (
            <Crate
              // Ядро вже зарахувало відповідь, а морква ще летить.
              count={progress.correct - (correct && !done ? 1 : 0)}
              most={width > 600 ? 12 : turns ? 4 : 8}
            />
          )}
          {turns && (
            <Button
              variant="accent"
              aria-disabled={!canTurn}
              onClick={nextTurn}
            >
              Наступні
            </Button>
          )}
        </div>
      )}
    </div>
  )

  /** Дугою в «Урожай», а на низькому екрані — угору, за край поля. */
  function renderCarrot({ x, top }: { x: number; top: number }) {
    const way = between(result, 0.35, 0.9)
    const from = { x: x - plan.sign.width * 0.3, y: top - 20 * scale }
    const to = plan.low
      ? { x: from.x, y: -40 }
      : { x: width / 2, y: height - plan.bar / 2 }
    const arc = plan.low ? 0 : Math.sin(Math.PI * way) * 50
    return (
      <g
        data-carrot
        transform={`translate(${from.x + (to.x - from.x) * way} ${from.y + (to.y - from.y) * way - arc}) rotate(${-28 + way * 388}) scale(${scale * (1 - way * 0.4)})`}
      >
        <Carrot />
      </g>
    )
  }
}
