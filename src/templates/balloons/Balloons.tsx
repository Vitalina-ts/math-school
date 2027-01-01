import { useRef, type CSSProperties } from 'react'
import type { Speed } from '../../engine/game'
import { MathText } from '../../math/MathText'
import { visibleLength } from '../../math/parseMath'
import { useFit } from '../../math/useFit'
import type { StageProps } from '../template'
import { Landscape } from './Landscape'

/** За скільки секунд кулька пролітає знизу догори. */
const seconds: Record<Speed, number> = { calm: 14, normal: 9, fast: 6 }

// Колір і старт залежать від місця, а не від відповіді: варіанти щоразу перемішані.
const places = [
  { color: 'bg-[#c9282c] text-white', knot: '#c9282c', row: 0.36, pair: 0.64 },
  { color: 'bg-[#2540cf] text-white', knot: '#2540cf', row: 0.5, pair: 0.67 },
  { color: 'bg-[#ffd23f] text-navy', knot: '#ffd23f', row: 0.42, pair: 0.22 },
  { color: 'bg-navy text-white', knot: '#161a3a', row: 0.56, pair: 0.25 },
]

/** Розмір спільний для всіх кульок: інакше довша відповідь вирізнялася б. */
function textStyle(longest: number) {
  if (longest <= 3)
    return 'font-heading font-bold [--size:1.875rem] row:[--size:2.25rem] short:[--size:1.5rem] [&_.katex]:text-[1.6em]!'
  if (longest <= 6)
    return 'font-heading font-bold [--size:1.25rem] row:[--size:1.5rem] short:[--size:1.125rem]'
  return 'font-semibold leading-tight [--size:1.125rem] row:[--size:1.25rem] short:[--size:1rem]'
}
/** Довгій відповіді — ширша кулька. Місце під текст описано в index.ts. */
const roundSize = 'h-33 w-28 row:h-44 row:w-36 short:h-24 short:w-20'
const wideSize = 'h-33 w-38 row:h-44 row:w-38 short:h-25 short:w-32'

export function Balloons({
  questionId,
  choices,
  speed,
  still,
  paused,
  answered,
  onAnswer,
}: StageProps) {
  // Після відповіді кульки завмирають так само, як на паузі.
  const stopped = paused || answered !== undefined
  const longest = Math.max(...choices.map(({ text }) => visibleLength(text)))
  const size = textStyle(longest)
  const ref = useRef<HTMLUListElement>(null)
  useFit(ref, questionId)
  return (
    <div className="absolute inset-0 [container-type:size] overflow-hidden">
      <Landscape />
      <ul
        ref={ref}
        style={{ '--count': choices.length } as CSSProperties}
        // Угорі кульки розчиняються, а не зрізаються краєм поля.
        className={`${still ? '' : 'mask-t-from-85%'} relative mx-auto grid h-full max-w-5xl auto-rows-fr grid-cols-2 px-1 row:grid-cols-[repeat(var(--count),minmax(0,1fr))]`}
      >
        {choices.map(({ id, text }, i) => {
          const { color, knot, row, pair } = places[i % places.length]
          const popped = id === answered?.choiceId
          return (
            <li
              // Нове завдання — нові кульки, а не ті самі посеред польоту.
              key={`${questionId}-${id}`}
              style={
                {
                  '--col': (i % 2) + 1,
                  // На телефоні по дві в стовпці: летять одна за одною.
                  '--line': still ? Math.floor(i / 2) + 1 : 1,
                  '--rise': `${seconds[speed]}s`,
                  '--pair': -pair,
                  '--row': -row,
                } as CSSProperties
              }
              className={`${still ? 'sm:even:pb-24' : ''} pointer-events-none col-start-(--col) row-start-(--line) flex min-w-0 items-center justify-center pb-8 [--start:var(--pair)] row:col-auto row:row-auto row:[--start:var(--row)]`}
            >
              <button
                type="button"
                disabled={stopped}
                onClick={() => onAnswer({ questionId, choiceId: id })}
                style={{ animationPlayState: stopped ? 'paused' : 'running' }}
                // Під фокусом із клавіатури кулька стоїть посередині, щоб її було видно.
                className={`group pointer-events-auto relative cursor-pointer touch-manipulation focus-visible:z-1 focus-visible:animate-none focus-visible:outline-none disabled:cursor-default ${longest > 6 ? wideSize : roundSize} ${
                  still
                    ? ''
                    : 'animate-[balloon-rise_var(--rise)_linear_calc(var(--rise)*var(--start))_infinite]'
                }`}
              >
                <span
                  className={`absolute inset-0 ${still ? '' : 'transition duration-200'} ${popped ? 'scale-150 opacity-0' : ''}`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 60"
                    className="absolute top-full left-1/2 h-9 -translate-x-1/2 text-on-sky row:h-15 short:h-8"
                  >
                    <path
                      d="M10 6c8 16 4 34-2 52"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                    />
                    <path d="M10 0l6 10H4z" fill={knot} />
                  </svg>
                  <span
                    className={`absolute inset-0 grid place-items-center rounded-[50%/46%_46%_54%_54%] wrap-anywhere text-[length:calc(var(--size)*var(--fit,1))] ring-3 ring-on-sky outline-offset-5 outline-on-sky group-focus-visible:outline-4 ${color} ${size}`}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-[13%] left-[22%] h-[17%] w-[11%] rotate-18 rounded-[50%] bg-white/45"
                    />
                    <span
                      data-fit
                      className="relative grid h-[72%] w-[76%] place-items-center"
                    >
                      <span className="max-w-full">
                        <MathText>{text}</MathText>
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-[7%] hidden font-sans text-sm font-semibold row:pointer-fine:block short:pointer-fine:hidden"
                    >
                      {i + 1}
                    </span>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
