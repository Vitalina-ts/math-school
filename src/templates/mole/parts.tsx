import { memo } from 'react'
import { MathText } from '../../math/MathText'
import { Icon } from '../../ui/Icon'

/* Контури — з погоджених макетів. У темній темі обвід світлий: on-sky. */

const dirt = '#3b2418'
const wood = '#8a5a34'
const skin = '#e8b796'
const ink = '#161a3a'

/** Кріт стоїть на y = 0, заввишки 72. */
export const Mole = memo(function Mole({
  mood = 'calm',
  blinking = false,
  paused = false,
  outline = true,
}: {
  mood?: 'calm' | 'happy' | 'sly'
  blinking?: boolean
  paused?: boolean
  /** На обкладинці обвід темний в обох темах. */
  outline?: boolean
}) {
  return (
    <>
      <path
        d="M-34 8V-34q0-38 34-38t34 38V8z"
        fill="#6b4632"
        className={outline ? 'stroke-on-sky' : 'stroke-navy'}
        strokeWidth="1.6"
      />
      <ellipse cy="-28" rx="18" ry="13" fill={skin} />
      {mood === 'happy' ? (
        <path
          d="M-17-49q5-6 10 0M7-49q5-6 10 0"
          stroke={ink}
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      ) : (
        <g
          className={
            blinking
              ? 'origin-[0_-48px] animate-[mole-blink_3.4s_linear_infinite]'
              : undefined
          }
          style={{ animationPlayState: paused ? 'paused' : 'running' }}
        >
          <circle cx="-12" cy="-48" r="4.4" fill={ink} />
          <circle cx="12" cy="-48" r="4.4" fill={ink} />
          <circle cx="-10.6" cy="-49.4" r="1.4" fill="#fff" />
          <circle cx="13.4" cy="-49.4" r="1.4" fill="#fff" />
        </g>
      )}
      <ellipse cy="-35" rx="6.5" ry="5" fill="#e5383b" />
      {mood === 'sly' && (
        <path
          d="M-8-22q8 8 16 0"
          stroke={ink}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
      )}
    </>
  )
})

/** Вістря внизу, y = 18. */
export const Carrot = memo(function Carrot() {
  return (
    <>
      <path
        d="M-6-14q-4-10 0-14M0-14q0-10 2-16M6-14q4-8 8-10"
        className="stroke-[#1b6f49] dark:stroke-[#86ddb0]"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M-9-14h18L0 18z" fill="#f28c28" stroke={ink} strokeWidth="1.5" />
    </>
  )
})

/** Сачок накриває все, що стоїть на y = 0. */
export const Net = memo(function Net() {
  return (
    <>
      <path
        d="M34-56L104-98"
        stroke={wood}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M-50 2Q-44-96 0-96T50 2z"
        fill="#dff3ff"
        fillOpacity=".5"
        stroke="#ffd23f"
        strokeWidth="5"
      />
      <path
        d="M-32 0Q-28-70 0-94M32 0Q28-70 0-94M-45-34H45M-36-64H36"
        stroke="#fff"
        strokeOpacity=".85"
        strokeWidth="2"
        fill="none"
      />
    </>
  )
})

/** Лапки на верхньому краї таблички. */
export function Paws() {
  return [-30, 30].map((x) => (
    <ellipse
      key={x}
      cx={x}
      cy="-4"
      rx="9"
      ry="7"
      fill={skin}
      stroke={ink}
      strokeWidth="1.5"
    />
  ))
}

/** Нора, з якої ще ніхто не виходив: земля ворушиться. */
export function Digging({
  moving,
  paused,
}: {
  moving: boolean
  paused: boolean
}) {
  return (
    <path
      d="M-16 0l6-9 6 6 7-9 6 9 7-5"
      stroke={wood}
      strokeWidth="3"
      fill="none"
      className={
        moving
          ? 'animate-[mole-dig_.5s_ease-in-out_infinite_alternate]'
          : undefined
      }
      style={{ animationPlayState: paused ? 'paused' : 'running' }}
    />
  )
}

export function Hole({
  x,
  y,
  radius,
}: {
  x: number
  y: number
  radius: number
}) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={radius}
      ry={Math.min(15, radius * 0.17)}
      fill={dirt}
      className="stroke-on-sky"
      strokeWidth="1.6"
    />
  )
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${scale})`}
      d="M0 22a11 11 0 0110-13 16 16 0 0130-3 12 12 0 0118 8 8 8 0 01-2 8z"
      fill="#fff"
      className="opacity-90 dark:opacity-15"
    />
  )
}

/** Небо малює плеєр, тут хмари й лука. top — де починається земля. */
export const Meadow = memo(function Meadow({
  width,
  height,
  top,
  clouds,
}: {
  width: number
  height: number
  top: number
  clouds: boolean
}) {
  const wide = width > 600
  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      className="absolute inset-0"
    >
      {clouds && (
        <>
          <Cloud x={width * 0.06} y={4} scale={wide ? 1.5 : 0.9} />
          <Cloud x={width * 0.8} y={8} scale={wide ? 1.3 : 0.8} />
        </>
      )}
      <path
        d={`M0 ${top}Q${width * 0.28} ${top - 26} ${width * 0.55} ${top - 6}T${width} ${top - 14}V${height}H0z`}
        className="fill-hill"
      />
      {[
        [0.5, 0.5],
        [0.06, 0.55],
        [0.95, 0.48],
        [0.5, 0.86],
      ].map(([x, y]) => (
        <path
          key={`${x}-${y}`}
          d={`M${width * x - 9} ${height * y}l5-12 5 12 5-15 4 15`}
          className="stroke-grass"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      ))}
    </svg>
  )
})

/**
 * Табличка. Схована показує лише номер: її тексту в розмітці немає.
 * memo — щоб формули не малювалися щокадру, доки кроти рухаються.
 */
export const Sign = memo(function Sign({
  number,
  text,
  mark,
  size,
  numbers,
}: {
  number: number
  /** undefined — табличку сховано. */
  text?: string
  mark?: 'check' | 'x'
  size: number
  /** Лише числа — заголовним шрифтом. */
  numbers: boolean
}) {
  return (
    <span
      className={`relative block size-full rounded-[9px] border-[2.5px] px-1.5 py-1 text-navy shadow-[0_3px_0_#161a3a40] ${text === undefined ? 'bg-[#d9b98c]' : 'bg-white'} ${mark === 'check' ? 'border-[#1b6f49] ring-3 ring-[#1b6f49]' : mark === 'x' ? 'border-[#b3202a] ring-3 ring-[#b3202a]' : 'border-navy'}`}
    >
      {text !== undefined && (
        // Класи ті самі, що в measure з math/tools.ts: розмір міряє вона.
        <span
          data-fit
          className={`grid size-full items-center text-center leading-tight wrap-anywhere ${numbers ? 'font-heading font-bold' : 'font-sans font-semibold'}`}
          style={{ fontSize: size }}
        >
          <span className="min-w-0">
            <MathText>{text}</MathText>
          </span>
        </span>
      )}
      <span
        aria-hidden="true"
        className={`absolute -top-2.5 -left-1.5 size-6 place-items-center rounded-full border-2 border-navy bg-white text-xs font-semibold ${text === undefined ? 'grid' : 'hidden pointer-fine:grid'}`}
      >
        {number}
      </span>
      {mark && (
        <span
          data-mark={mark}
          className={`absolute -top-2.5 -right-1.5 grid size-7 place-items-center rounded-full border-2 border-white text-white ${mark === 'x' ? 'bg-[#b3202a]' : 'bg-[#1b6f49]'}`}
        >
          <Icon name={mark} />
        </span>
      )}
    </span>
  )
})

/** «Урожай»: зібрана морква. Решту, що не вмістилася, показує число. */
export const Crate = memo(function Crate({
  count,
  most,
}: {
  count: number
  most: number
}) {
  return (
    <div
      aria-hidden="true"
      data-harvest={count}
      className="flex items-center gap-2 font-semibold"
    >
      Урожай
      <span className="flex h-9 min-w-9 items-center gap-0.5 rounded-lg border-2 border-navy bg-[#f7ead2] px-2 text-navy">
        {Array.from({ length: Math.min(count, most) }, (_, i) => (
          <svg key={i} viewBox="-12 -32 27 52" className="h-6.5 w-3.5">
            <path
              d="M-6-14q-4-10 0-14M0-14q0-10 2-16M6-14q4-8 8-10"
              stroke="#1b6f49"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M-9-14h18L0 18z"
              fill="#f28c28"
              stroke={ink}
              strokeWidth="1.5"
            />
          </svg>
        ))}
        {count > most && <b>+{count - most}</b>}
      </span>
    </div>
  )
})
