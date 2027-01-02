import type { CSSProperties } from 'react'
import type { Box } from './layout'

export type CarColor = 'blue' | 'red' | 'green'
export const carColors: Record<CarColor, string> = {
  blue: '#2540cf',
  red: '#c9282c',
  green: '#1b6f49',
}
/** Номер на дверцятах: машини різняться не лише кольором. */
const numbers: Record<CarColor, string> = { blue: '', red: '7', green: '3' }
/** Сильніший суперник угорі, учень посередині. */
export const rivalColors: CarColor[] = ['red', 'green']

/** Машина 144×72. turning — колеса крутяться, paused — завмерли. */
export function Car({
  color,
  at,
  turning = false,
  paused = false,
}: {
  color: CarColor
  at?: string
  turning?: boolean
  paused?: boolean
}) {
  return (
    <g transform={at}>
      <path
        d="M2 40q4-14 26-15 16-23 34-23h20q18 0 30 23 26 1 28 16v17H2z"
        fill={carColors[color]}
        stroke="#fff"
        strokeWidth="2"
      />
      <path
        d="M40 25q10-15 22-15h4v15zM72 10h10q12 0 20 15H72z"
        fill="#dfe4ff"
      />
      <path d="M130 34h9v7h-9z" fill="#ffd23f" />
      <text
        x="70"
        y="48"
        textAnchor="middle"
        fontSize="20"
        fontWeight="700"
        fill="#fff"
      >
        {numbers[color]}
      </text>
      {[32, 110].map((x) => (
        <g key={x} transform={`translate(${x} 58)`}>
          <circle r="12" fill="#161a3a" stroke="#fff" strokeWidth="1.5" />
          <g
            className={
              turning ? 'animate-[race-wheel_.6s_linear_infinite]' : undefined
            }
            style={{ animationPlayState: paused ? 'paused' : 'running' }}
          >
            <circle r="4.5" fill="#fff" />
            <path d="M-9 0H9M0-9V9" stroke="#fff" strokeWidth="1.5" />
          </g>
        </g>
      ))}
    </g>
  )
}

export const boxStyle = ({ x, y, width, height }: Box): CSSProperties => ({
  left: x,
  top: y,
  width,
  height,
})

/** Шар, що пливе вліво: ширший за сцену на один повтор. */
function Layer({
  shift,
  seconds,
  moving,
  paused,
  className,
  style,
}: {
  shift: number
  seconds: number
  moving: boolean
  paused: boolean
  className: string
  style: CSSProperties
}) {
  return (
    <div
      data-flow
      className={`absolute left-0 ${moving ? 'animate-[race-flow_var(--pace)_linear_infinite]' : ''} ${className}`}
      style={
        {
          right: -shift,
          '--shift': `${-shift}px`,
          '--pace': `${seconds}s`,
          animationPlayState: paused ? 'paused' : 'running',
          ...style,
        } as CSSProperties
      }
    />
  )
}

const block = (x: number, width: number, height: number) =>
  `M${x} 80V${80 - height}h${width}V80z`
const skyline = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 80"><path d="${[
    block(10, 62, 46),
    block(96, 66, 74),
    block(176, 58, 38),
    block(262, 64, 62),
    block(350, 46, 30),
    block(410, 54, 54),
  ].join('')}"/></svg>`,
)

/** Дорога з розміткою й місто. */
export function Road({
  top,
  lane,
  city,
  cityTop,
  moving,
  paused,
}: {
  top: number
  lane: number
  city: boolean
  cityTop: number
  moving: boolean
  paused: boolean
}) {
  const cityHeight = Math.min(80, top - cityTop)
  const image = `url("data:image/svg+xml,${skyline}")`
  return (
    <>
      {city && (
        <Layer
          shift={480}
          seconds={26}
          moving={moving}
          paused={paused}
          className="bg-city"
          style={{
            top: top - cityHeight,
            height: cityHeight,
            maskImage: image,
            maskSize: '480px 80px',
            maskRepeat: 'repeat-x',
            maskPosition: 'left bottom',
          }}
        />
      )}
      <div
        className="absolute inset-x-0 bottom-0 border-y-3 border-white bg-navy"
        style={{ top }}
      />
      {[1, 2].map((line) => (
        <Layer
          key={line}
          shift={56}
          seconds={0.7}
          moving={moving}
          paused={paused}
          className="h-0.5 opacity-60"
          style={{
            top: top + lane * line,
            backgroundImage:
              'repeating-linear-gradient(90deg, #fff 0 32px, transparent 32px 56px)',
          }}
        />
      ))}
    </>
  )
}

/** Спідометр — прикраса: показує темп руху, а не оцінку. */
export function Gauge({ kmh }: { kmh: number }) {
  const angle = -90 + (Math.min(kmh, 180) / 180) * 180
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 66"
      className="h-full max-h-16 shrink-0"
    >
      <path
        d="M12 60A48 48 0 01108 60"
        fill="none"
        stroke="#6b7199"
        strokeWidth="11"
      />
      <path
        d="M12 60A48 48 0 01108 60"
        fill="none"
        stroke="#ffd23f"
        strokeWidth="11"
        pathLength="180"
        strokeDasharray={`${angle + 90} 180`}
      />
      <path
        d="M60 60V22"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        transform={`rotate(${angle} 60 60)`}
      />
    </svg>
  )
}
