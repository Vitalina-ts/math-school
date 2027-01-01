import type { CSSProperties, ReactNode } from 'react'
import { locoSize, type Car, type Yard } from './yard'

/** Колір залежить від колії, а не від відповіді: варіанти щоразу перемішані. */
export const colors = [
  { back: 'bg-[#c9282c]', text: 'text-white', fill: '#c9282c' },
  { back: 'bg-[#2540cf]', text: 'text-white', fill: '#2540cf' },
  { back: 'bg-[#ffd23f]', text: 'text-navy', fill: '#ffd23f' },
  { back: 'bg-navy', text: 'text-white', fill: '#161a3a' },
]
export const colorOf = (place: number) => colors[place % colors.length]

/** Ставить предмет серединою низу на рейки. */
export const onRails = (
  { x, y, angle, opacity }: Car,
  width: number,
  height: number,
): CSSProperties => ({
  width,
  height,
  opacity,
  transformOrigin: '50% 100%',
  transform: `translate(${x - width / 2}px, ${y - height}px) rotate(${angle}deg)`,
})

const cargoes = [
  <g key="apple">
    <circle cy="-8" r="8.5" fill="#e5383b" />
    <path d="M0-16q1-6 6-6" stroke="#2f7f5c" strokeWidth="3" fill="none" />
  </g>,
  <g key="ball">
    <circle cy="-9" r="9" fill="#fff" />
    <path d="M-9-9H9" stroke="#e5383b" strokeWidth="4" />
  </g>,
  <path
    key="star"
    d="M0-20l3.500 7 8 1-5.500 5.500 1.500 8-7.500-4-7.500 4 1.500-8-5.500-5.500 8-1z"
    fill="#ffd23f"
  />,
  <g key="gift">
    <path d="M-8-16H8V0H-8z" fill="#9fe0c0" />
    <path d="M0-16V0M-8-8H8" stroke="#e5383b" strokeWidth="3" />
  </g>,
]

/** Вантаж змінюється по колу з кожним вагоном. */
export const Cargo = ({
  number,
  x,
  y,
}: {
  number: number
  x: number
  y: number
}) => (
  <g transform={`translate(${x} ${y})`}>{cargoes[number % cargoes.length]}</g>
)

export const Flag = ({ x, y }: { x: number; y: number }) => (
  <path
    d={`M${x} ${y}v-20l13 5-13 5`}
    fill="#ffd23f"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinejoin="round"
  />
)

type WagonProps = {
  place: number
  yard: Pick<Yard, 'wagon'>
  /** Номер у складі. undefined — ще без вантажу. */
  number?: number
  onTime?: boolean
  className?: string
  children?: ReactNode
}

/** Вагон на всю висоту батька: кузов і колеса. */
export function Wagon({
  place,
  yard,
  number,
  onTime,
  className = '',
  children,
}: WagonProps) {
  const { back, text } = colorOf(place)
  const { width, height, wheel } = yard.wagon
  return (
    <span className="absolute inset-0 block text-on-sky">
      {number !== undefined && (
        <svg
          aria-hidden="true"
          className="absolute bottom-full left-0 overflow-visible"
          width={width}
          height="1"
        >
          {[0.25, 0.5, 0.75].map((part) => (
            <Cargo key={part} number={number} x={width * part} y={1} />
          ))}
          {onTime && <Flag x={8} y={1} />}
        </svg>
      )}
      <span
        data-fit
        className={`absolute inset-x-0 top-0 grid place-items-center overflow-hidden rounded-md border-[2.5px] border-on-sky px-1.5 text-center ${back} ${text} ${className}`}
        style={{ height }}
      >
        {children}
      </span>
      {[0.2, 0.8].map((part) => (
        <span
          key={part}
          aria-hidden="true"
          className="absolute bottom-0 rounded-full border-[1.5px] border-on-sky bg-navy"
          style={{
            width: wheel * 2,
            height: wheel * 2,
            left: width * part - wheel,
          }}
        />
      ))}
    </span>
  )
}

/** Повна висота вагона: колеса наполовину заходять під кузов. */
export const wagonFull = ({ wagon }: Pick<Yard, 'wagon'>) =>
  wagon.height + wagon.wheel

export function Loco({ steam = false }: { steam?: boolean }) {
  const { width, height } = locoSize
  return (
    <svg
      aria-hidden="true"
      viewBox={`-4 0 ${width} ${height}`}
      className="block size-full overflow-visible"
      stroke="currentColor"
    >
      {steam && (
        <g fill="#fff" stroke="none" className="dark:opacity-25">
          <circle cx="56" cy="-8" r="6" />
          <circle cx="44" cy="-18" r="9" />
          <circle cx="28" cy="-26" r="12" />
        </g>
      )}
      <path d="M0 6h32v54H0zM32 28h40v32H32z" fill="#c9282c" strokeWidth="2" />
      <path
        d="M-3 1h38v7H-3zM52 9h12v19H52zM48 4h20v6H48zM72 60h14L72 44z"
        fill="#161a3a"
        strokeWidth="1.500"
      />
      <path d="M8 16h16v14H8z" fill="#dfe4ff" stroke="none" />
      {[12, 38, 62].map((x) => (
        <g key={x}>
          <circle cx={x} cy="63" r="8" fill="#161a3a" strokeWidth="1.500" />
          <circle cx={x} cy="63" r="3" fill="#fff" stroke="none" />
        </g>
      ))}
    </svg>
  )
}

export function Rail({ d, lit = false }: { d: string; lit?: boolean }) {
  return (
    <g fill="none">
      {lit && (
        <path d={d} stroke="#ffd23f" strokeWidth="26" strokeLinecap="round" />
      )}
      <path
        d={d}
        className={lit ? 'stroke-navy' : 'stroke-on-sky'}
        strokeWidth="11"
      />
      <path
        d={d}
        className={lit ? 'stroke-[#ffd23f]' : 'stroke-grass'}
        strokeWidth="6.500"
      />
      <path d={d} stroke="#8a6a4f" strokeWidth="18" strokeDasharray="5 12" />
    </g>
  )
}
