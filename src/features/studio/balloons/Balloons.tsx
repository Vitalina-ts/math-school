import { useEffect, type CSSProperties } from 'react'
import type { Speed, TemplateProps } from '../core/game'
import { MathText } from '../math/MathText'
import { visibleLength } from '../math/parseMath'

/** За скільки секунд кулька пролітає знизу догори. */
const seconds: Record<Speed, number> = { calm: 14, normal: 9, fast: 6 }

// Колір залежить від місця, а не від відповіді: варіанти щоразу перемішані.
const colors = [
  { balloon: 'bg-red text-white', knot: 'text-red' },
  { balloon: 'bg-blue text-white', knot: 'text-blue' },
  { balloon: 'bg-yel text-ink', knot: 'text-yel' },
  { balloon: 'bg-ink text-white', knot: 'text-ink' },
]
/** Яку частину шляху кульки пройшли на старті: одразу всі видно, але не в ряд. */
const starts = [0.36, 0.5, 0.42, 0.56]

export function Balloons({
  question,
  speed,
  paused,
  picked,
  onAnswer,
}: TemplateProps) {
  const { options } = question

  // Клавіші 1–4: кульки зліва направо.
  useEffect(() => {
    if (paused) return
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      const option = /^[1-9]$/.test(event.key) && options[+event.key - 1]
      if (option) onAnswer(option.id)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [paused, options, onAnswer])

  return (
    <div className="absolute inset-0 [container-type:size] overflow-hidden">
      <Landscape />
      <ul className="mx-auto flex h-full max-w-5xl px-1">
        {options.map((option, i) => {
          const color = colors[i % colors.length]
          const popped = option.id === picked
          return (
            <li
              // Нове завдання — нові кульки, а не ті самі посеред польоту.
              key={`${question.id}-${option.id}`}
              className="flex min-w-0 flex-1 items-center justify-center"
            >
              <button
                type="button"
                disabled={paused}
                onClick={() => onAnswer(option.id)}
                style={
                  {
                    '--rise': `${seconds[speed]}s`,
                    animationDelay: `${-seconds[speed] * starts[i % starts.length]}s`,
                    animationPlayState: paused ? 'paused' : 'running',
                  } as CSSProperties
                }
                // Під фокусом із клавіатури кулька стоїть посередині, щоб її було видно.
                className="group relative h-24 w-20 cursor-pointer touch-manipulation disabled:cursor-default motion-safe:animate-[balloon-rise_var(--rise)_linear_infinite] focus-visible:animate-none focus-visible:outline-none sm:h-34 sm:w-29 short:h-24 short:w-20"
              >
                <span
                  className={`absolute inset-0 transition duration-200 motion-reduce:transition-none ${popped ? 'scale-150 opacity-0' : ''}`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 70"
                    className={`absolute top-full left-1/2 -mt-1 h-16 -translate-x-1/2 ${color.knot}`}
                  >
                    <path
                      d="M10 6c8 20 4 42-4 62"
                      fill="none"
                      stroke="#161a3a"
                      strokeWidth="2.5"
                    />
                    <path d="M10 0l6 10H4z" fill="currentColor" />
                  </svg>
                  <span
                    className={`absolute inset-0 grid place-items-center rounded-[50%] p-1 font-heading font-bold wrap-anywhere outline-offset-3 outline-blue group-focus-visible:outline-4 ${color.balloon} ${visibleLength(option.text) > 4 ? 'text-label' : 'text-h3 sm:text-h2 short:text-h3'}`}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-[18%] left-[24%] h-[22%] w-[15%] rounded-[50%] bg-white/50"
                    />
                    <span className="relative">
                      <MathText>{option.text}</MathText>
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

function Landscape() {
  return (
    <div aria-hidden="true">
      {['top-[14%] left-[5%]', 'top-[8%] right-[7%]'].map((place) => (
        <svg
          key={place}
          viewBox="0 0 150 54"
          className={`absolute w-24 sm:w-36 ${place}`}
        >
          <path
            d="M0 54C4 30 24 20 48 26 58 2 92-8 108 12c28-6 46 14 42 42z"
            fill="#fff"
          />
        </svg>
      ))}
      <svg
        viewBox="0 0 1280 130"
        preserveAspectRatio="none"
        className="absolute bottom-0 h-1/6 w-full"
      >
        <path
          d="M0 45C300-30 560 0 760 40s360 30 520-35v125H0z"
          fill="#4ba57d"
        />
        <path d="M0 85c300-55 600-25 800 5s340 5 480-30v70H0z" fill="#2f7d5b" />
      </svg>
    </div>
  )
}
