import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { Speed } from '../../engine/game'
import { MathText } from '../../math/MathText'
import { visibleLength } from '../../math/parseMath'
import { useFit } from '../../math/useFit'
import { Icon } from '../../ui/Icon'
import { useClock } from '../../ui/useClock'
import type { StageProps } from '../template'
import { Hero } from './Hero'
import { doorAt, type Layout } from './layout'
import {
  advance,
  canFollow,
  createMaze,
  doorsOf,
  endOf,
  goTo,
  isLit,
  jumpTo,
  lightRadius,
  neighbour,
  placeOf,
  route,
  runFrom,
  standAt,
  startOf,
  vectorOf,
  type Direction,
  type Walk,
} from './maze'

/** Клітинок за секунду. Часу на відповідь швидкість не обмежує. */
const pace: Record<Speed, number> = { calm: 3, normal: 5, fast: 7 }
const exitMs = 900
const mistakeMs = 1200
/** Після згорнутої вкладки герой іде далі, а не перестрибує. */
const longestFrame = 100

/** За місцем клавіші, а не за літерою: WASD працює і в українській розкладці. */
const keys: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
}
const directions: [Direction, string, number][] = [
  ['up', 'Вгору', 0],
  ['right', 'Праворуч', 90],
  ['down', 'Вниз', 180],
  ['left', 'Ліворуч', 270],
]

/** Розмір спільний для всіх табличок: інакше довша відповідь вирізнялася б. */
function textStyle(longest: number, { width, height }: Layout['plate']) {
  const short = longest <= 6
  const byWidth = (width - 24) / (longest * (short ? 0.78 : 0.56))
  return {
    className: short ? 'font-heading font-bold' : 'font-semibold',
    size: Math.max(14, Math.min(height * 0.5, byWidth, 44)),
    // Дріб удвічі вищий за рядок, а цифри в ньому менші за шрифт.
    formula: Math.max(14, Math.min(height * 0.55, byWidth * 1.3, 50)),
  }
}

/** Одне завдання в одному лабіринті. */
export function Field({
  questionId,
  choices,
  speed,
  still,
  paused,
  answered,
  settings,
  layout,
  onAnswer,
  onSettled,
}: StageProps & { layout: Layout }) {
  const { grid, cell: side, maze: box } = layout
  const ref = useRef<HTMLDivElement>(null)
  useFit(ref, questionId)
  const [maze] = useState(() => createMaze(grid))
  const [walk, setWalk] = useState<Walk>(() => standAt(startOf(grid)))
  /** Двері, у які герой зайде сам. */
  const [entering, setEntering] = useState<number>()
  const held = useRef<Direction>(undefined)
  const drag = useRef<{ pointer: number; cell: number; moved: boolean }>(
    undefined,
  )

  const doors = doorsOf(grid, choices.length)
  const auto = settings.auto === true
  const fog = settings.fog === true && !answered
  const open = !paused && !answered
  const moving = walk.queue.length > 0
  const here = moving ? -1 : doors.indexOf(walk.cell)

  const total = answered?.correct ? exitMs : mistakeMs
  const clock = useClock(questionId, !!answered && !still && !paused, total)
  const shown = answered ? (still ? 1 : clock / total) : 0
  const done = shown >= 1
  useEffect(() => {
    if (done) onSettled(questionId)
  }, [done, questionId, onSettled])

  // Хода. На паузі й після відповіді герой стоїть, навіть між клітинками.
  const running = moving && open
  useEffect(() => {
    if (!running) return
    let last: number | undefined
    let frame = requestAnimationFrame(function tick(now) {
      const passed = Math.min(longestFrame, now - (last ?? now))
      last = now
      const direction = held.current
      setWalk((one) =>
        advance(one, maze, (passed / 1000) * pace[speed], direction),
      )
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [running, maze, speed])

  // Натиснуте до паузи, відповіді чи переходу в інше вікно не діє після них.
  useEffect(() => {
    const release = () => {
      held.current = undefined
      drag.current = undefined
    }
    if (!open) release()
    window.addEventListener('blur', release)
    return () => window.removeEventListener('blur', release)
  }, [open])

  // Швидкий рух пальця браузер вважає гортанням із розгону й не помічає
  // наступного дотику. Усередині лабіринту гортання немає.
  const corridors = useRef<HTMLDivElement>(null)
  const plates = useRef<(HTMLButtonElement | null)[]>([])
  useEffect(() => {
    const area = corridors.current
    const stop = (event: TouchEvent) => {
      // Дотик до кнопки-стрілки лишається звичайним натисканням.
      if (!(event.target as Element).closest('button')) event.preventDefault()
    }
    area?.addEventListener('touchstart', stop, { passive: false })
    return () => area?.removeEventListener('touchstart', stop)
  }, [])

  const move = useCallback(
    (target: number) => {
      setEntering(undefined)
      setWalk((one) => (still ? jumpTo : goTo)(one, maze, target))
    },
    [maze, still],
  )
  const enter = useCallback(
    (door: number) => onAnswer({ questionId, choiceId: choices[door].id }),
    [onAnswer, questionId, choices],
  )
  /** Перша дія веде до дверей, друга — заходить. */
  const choose = useCallback(
    (door: number) => {
      if (door === here) return enter(door)
      held.current = undefined
      move(doors[door])
      if (auto) setEntering(door)
    },
    [here, enter, move, doors, auto],
  )
  useEffect(() => {
    if (open && entering !== undefined && entering === here) enter(entering)
  }, [open, entering, here, enter])

  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      const { key, code, target, repeat } = event
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const direction = keys[code] ?? keys[key]
      if (direction) {
        // Інакше стрілка гортала б сторінку.
        event.preventDefault()
        if (still) {
          const next = neighbour(maze, walk.cell, direction)
          if (next !== undefined) return move(next)
        } else if (!repeat) {
          held.current = direction
          setEntering(undefined)
          setWalk((one) => {
            const from = one.part > 0 ? one.queue[0] : one.cell
            const next = neighbour(maze, from, direction)
            return next === undefined ? one : goTo(one, maze, next)
          })
        }
        // Двері — окремий натиск: затримана стрілка в них не заводить.
        if (
          !repeat &&
          here >= 0 &&
          doorAt(layout, doors[here]).out === direction
        )
          enter(here)
      } else if (repeat) return
      else if (/^[1-9]$/.test(key)) {
        if (doors[+key - 1] === undefined) return
        // Далі Enter стосується дверей, а не кнопки, де був фокус.
        plates.current[+key - 1]?.focus({ preventScroll: true })
        choose(+key - 1)
      } else if (
        key === 'Enter' &&
        here >= 0 &&
        // На кнопці Enter натискає саме її.
        !(target instanceof Element && target.closest('button, a'))
      ) {
        event.preventDefault()
        enter(here)
      }
    }
    function handleUp({ code, key }: KeyboardEvent) {
      if ((keys[code] ?? keys[key]) === held.current) held.current = undefined
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('keyup', handleUp)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('keyup', handleUp)
    }
  }, [open, still, maze, walk.cell, here, doors, layout, move, choose, enter])

  /** Клітинка під вказівником. undefined — поза лабіринтом. */
  const cellUnder = (event: ReactPointerEvent) => {
    const { left, top } = event.currentTarget.getBoundingClientRect()
    const x = Math.floor((event.clientX - left) / side)
    const y = Math.floor((event.clientY - top) / side)
    return x >= 0 && y >= 0 && x < grid.cols && y < grid.rows
      ? y * grid.cols + x
      : undefined
  }
  const press = (event: ReactPointerEvent) => {
    const cell = cellUnder(event)
    // Другий палець і права кнопка миші нічого не роблять.
    if (!open || !event.isPrimary || event.button !== 0 || cell === undefined)
      return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointer: event.pointerId, cell, moved: false }
  }
  const lead = (event: ReactPointerEvent) => {
    const now = drag.current
    const cell = cellUnder(event)
    if (!open || !now || now.pointer !== event.pointerId) return
    if (cell === undefined || cell === now.cell) return
    drag.current = { ...now, cell, moved: true }
    setEntering(undefined)
    setWalk((one) =>
      canFollow(maze, endOf(one), cell)
        ? still
          ? jumpTo(one, maze, cell)
          : goTo(one, maze, cell)
        : one,
    )
  }
  const release = (event: ReactPointerEvent) => {
    const now = drag.current
    drag.current = undefined
    if (!open || !now || now.pointer !== event.pointerId || now.moved) return
    // У тумані не можна вказати туди, чого не видно, і дорогою через невидиме.
    const path = route(maze, walk.cell, now.cell)
    if (!fog || path.every((one) => isLit(maze, walk, one))) move(now.cell)
  }

  const middle = (cell: number) => {
    const { x, y } = placeOf(grid, cell)
    return { x: (x + 0.5) * side, y: (y + 0.5) * side }
  }
  const line = (cells: number[]) =>
    cells
      .map((cell, i) => {
        const { x, y } = middle(cell)
        return `${i ? 'L' : 'M'}${x} ${y}`
      })
      .join('')

  const from = middle(walk.cell)
  const to = middle(walk.queue[0] ?? walk.cell)
  const hero = {
    x: from.x + (to.x - from.x) * walk.part,
    y: from.y + (to.y - from.y) * walk.part,
  }
  const picked = answered
    ? choices.findIndex(({ id }) => id === answered.choiceId)
    : -1
  const right = answered
    ? choices.findIndex(({ id }) => id === answered.correctId)
    : -1
  // Після правильної відповіді герой виходить за двері.
  const leaving = answered?.correct && picked >= 0 ? shown : 0
  if (leaving) {
    const [dx, dy] = vectorOf(doorAt(layout, doors[picked]).out)
    hero.x += dx * side * leaving
    hero.y += dy * side * leaving
  }

  const text = textStyle(
    Math.max(...choices.map((choice) => visibleLength(choice.text))),
    layout.plate,
  )
  const wall = Math.max(4, side * 0.08)
  const walls = maze.links
    .map((links, cell) => {
      const { x, y } = placeOf(grid, cell)
      const [a, b] = [(x + 1) * side, (y + 1) * side]
      return (
        (x < grid.cols - 1 && !links.includes(cell + 1)
          ? `M${a} ${b - side}V${b}`
          : '') +
        (y < grid.rows - 1 && !links.includes(cell + grid.cols)
          ? `M${a - side} ${b}H${a}`
          : '')
      )
    })
    .join('')
  const pathId = `fog-${questionId.replace(/\W/g, '')}`

  return (
    <div
      ref={ref}
      data-maze={`${grid.cols}×${grid.rows}`}
      data-moving={running || (answered && !done) ? '' : undefined}
      className={`absolute inset-0 ${still ? '' : 'animate-[maze-arrive_.3s_ease-out]'}`}
      style={{ animationPlayState: paused ? 'paused' : 'running' }}
    >
      <div
        ref={corridors}
        data-corridors=""
        onPointerDown={press}
        onPointerMove={lead}
        onPointerUp={release}
        onPointerCancel={() => (drag.current = undefined)}
        // Палець веде героя, а не гортає сторінку. Поза лабіринтом гортає.
        className={`absolute touch-none select-none ${open ? 'cursor-pointer' : ''}`}
        style={{
          left: box.x,
          top: box.y,
          width: box.width,
          height: box.height,
        }}
      >
        <svg
          aria-hidden="true"
          width={box.width}
          height={box.height}
          fill="none"
          strokeLinecap="round"
          className="absolute inset-0 overflow-visible"
        >
          <path
            d={`M0 0H${box.width}V${box.height}H0z`}
            className="fill-[#1b2ea0] dark:fill-[#0d1140]"
          />
          {answered && !answered.correct && right >= 0 && (
            <path
              data-way=""
              d={line(route(maze, startOf(grid), doors[right]))}
              pathLength="1"
              strokeDasharray="1 1"
              strokeDashoffset={1 - shown}
              stroke="#7fd6ab"
              strokeOpacity=".65"
              strokeWidth={side * 0.3}
              strokeLinecap="butt"
              strokeLinejoin="round"
            />
          )}
          <g
            stroke="#ffd23f"
            strokeWidth={Math.max(4, side * 0.06)}
            strokeDasharray={`0 ${side / 6}`}
          >
            {walk.trail.map((edge) => (
              <path key={edge} d={line(edge.split('-').map(Number))} />
            ))}
            {walk.part > 0 && (
              <path d={`M${from.x} ${from.y}L${hero.x} ${hero.y}`} />
            )}
          </g>
          <path data-walls="" d={walls} stroke="#fff" strokeWidth={wall} />
          {fog && (
            <>
              <mask id={pathId}>
                <path d={`M0 0H${box.width}V${box.height}H0z`} fill="#fff" />
                <circle
                  cx={hero.x}
                  cy={hero.y}
                  r={lightRadius * side}
                  fill="#000"
                />
                {[
                  ...new Set(walk.trail.flatMap((edge) => edge.split('-'))),
                ].map((cell) => {
                  const { x, y } = placeOf(grid, +cell)
                  return (
                    <rect
                      key={cell}
                      x={x * side}
                      y={y * side}
                      width={side}
                      height={side}
                      fill="#000"
                    />
                  )
                })}
              </mask>
              <path
                data-fog=""
                d={`M0 0H${box.width}V${box.height}H0z`}
                fill="#0b0f38"
                mask={`url(#${pathId})`}
              />
            </>
          )}
          <path
            d={`M0 0H${box.width}V${box.height}H0z`}
            stroke="#fff"
            strokeWidth={wall}
            strokeLinejoin="round"
          />
          {doors.map((cell, door) => (
            <Door
              key={cell}
              {...middle(cell)}
              side={side}
              wall={wall}
              out={doorAt(layout, cell).out}
              open={door === picked ? leaving : 0}
              barred={door === picked && !answered?.correct ? shown : 0}
            />
          ))}
          <Hero
            {...hero}
            size={Math.min(side * 0.27, 26)}
            opacity={1 - Math.max(0, leaving - 0.4) / 0.6}
          />
        </svg>
        {still &&
          open &&
          directions.map(([direction, name, angle]) => {
            const next = neighbour(maze, walk.cell, direction)
            if (next === undefined) return null
            const { x, y } = middle(next)
            return (
              <button
                key={direction}
                type="button"
                aria-label={name}
                // Кнопка стоїть на лабіринті, але дотик до неї — лише її.
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => move(runFrom(maze, walk.cell, direction))}
                className="absolute grid size-11 -translate-1/2 cursor-pointer touch-manipulation place-items-center"
                style={{ left: x, top: y }}
              >
                <span className="grid size-8 place-items-center rounded-full border-2 border-[#ffd23f] bg-white text-navy">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-5"
                    style={{ transform: `rotate(${angle}deg)` }}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.500"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                </span>
              </button>
            )
          })}
      </div>

      {choices.map(({ id, text: value }, door) => {
        const spot = doorAt(layout, doors[door])
        const mark =
          !answered || !done
            ? undefined
            : door === right
              ? 'check'
              : door === picked
                ? 'x'
                : undefined
        const ready = open && door === here
        return (
          <button
            key={id}
            type="button"
            ref={(element) => {
              plates.current[door] = element
            }}
            data-door={door + 1}
            aria-disabled={!open}
            onClick={() => open && choose(door)}
            // Затриманий Enter не має завести героя сам.
            onKeyDown={(event) => event.repeat && event.preventDefault()}
            className={`absolute touch-manipulation rounded-[9px] border-[2.5px] bg-white text-navy outline-offset-2 outline-white ${open ? 'cursor-pointer' : ''} ${
              mark === 'check'
                ? 'border-[#1b6f49]'
                : mark === 'x'
                  ? 'border-[#b3202a]'
                  : 'border-[#ffd23f]'
            } ${ready ? 'ring-4 ring-[#ffd23f]' : ''}`}
            style={{
              left: spot.plate.x,
              top: spot.plate.y,
              width: layout.plate.width,
              height: layout.plate.height,
            }}
          >
            <span className="sr-only">
              {ready ? 'Увійти у двері' : 'Двері'} {door + 1}:{' '}
            </span>
            <span
              data-fit
              className="absolute inset-0 grid place-items-center overflow-hidden px-1.5 text-center"
            >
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
            </span>
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-1 hidden text-xs font-semibold pointer-fine:block"
            >
              {door + 1}
            </span>
            {ready && (
              <span
                aria-hidden="true"
                className={`absolute z-1 rounded-md bg-[#ffd23f] px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-navy ${
                  layout.doors === 'ends'
                    ? `${spot.top ? 'top-full mt-0.5' : 'bottom-full mb-0.5'} ${spot.left ? 'left-1/2' : 'right-1/2'}`
                    : `left-1/2 -translate-x-1/2 ${spot.top ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`
                }`}
              >
                Увійти
              </span>
            )}
            {mark && (
              <span
                className={`absolute -top-2 -right-2 grid size-7 place-items-center rounded-full border-2 border-white text-white ${mark === 'x' ? 'bg-[#b3202a]' : 'bg-[#1b6f49]'}`}
              >
                <Icon name={mark} />
              </span>
            )}
          </button>
        )
      })}
      <p role="status" className="sr-only">
        {open &&
          here >= 0 &&
          `Герой біля дверей ${here + 1}. Натисніть ще раз, щоб увійти.`}
      </p>
    </div>
  )
}

/** Двері у зовнішній стіні: зачинені, відчинені або з ґратами. */
function Door({
  x,
  y,
  side,
  wall,
  out,
  open,
  barred,
}: {
  x: number
  y: number
  side: number
  wall: number
  out: Direction
  open: number
  barred: number
}) {
  const [dx, dy] = vectorOf(out)
  const at = `translate(${x + (dx * side) / 2} ${y + (dy * side) / 2}) rotate(${dx ? 90 : 0})`
  const half = side * 0.28
  // Угору на малюнку — назовні або всередину залежно від боку.
  const inside = dx ? dx : -dy
  return (
    <g transform={at}>
      {open > 0 && (
        <path
          d={`M${-half} 0H${half}L${half * 1.6} ${-inside * side * 0.4}H${-half * 1.6}z`}
          fill="#fff6c9"
          fillOpacity={open}
        />
      )}
      <path
        d={`M${-half} 0H${half - half * 1.8 * open}`}
        stroke="#ffd23f"
        strokeWidth={wall * 1.6}
        strokeLinecap="butt"
      />
      {barred > 0 &&
        [-0.7, -0.23, 0.23, 0.7].map((part) => (
          <path
            key={part}
            d={`M${half * part} 0V${inside * side * 0.3 * barred}`}
            stroke="#161a3a"
            strokeWidth={wall}
          />
        ))}
    </g>
  )
}
