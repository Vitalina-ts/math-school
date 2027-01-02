import { useEffect } from 'react'
import { useClock } from '../../ui/useClock'
import { useSize } from '../../ui/useSize'
import type { FinaleProps } from '../template'
import { planHarvest } from './layout'
import { Carrot, Hole, Meadow, Mole } from './parts'

const sceneMs = 3000
/** Більше в кошику не видно: далі показує число. */
const most = 15
const row = 5

const ease = (part: number) => {
  const at = Math.max(0, Math.min(1, part))
  return at * at * (3 - 2 * at)
}

/** Мир на городі: врожай у кошику, кротам теж дісталося по морквині. */
export function Harvest({
  still,
  paused = false,
  answers,
  onDone,
}: FinaleProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  const ms = useClock('harvest', !still && !paused, sceneMs)
  const over = ms >= sceneMs
  useEffect(() => {
    if (over) onDone()
  }, [over, onDone])

  const count = answers.length
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-harvest={count}
      className="absolute inset-0 overflow-hidden"
    >
      {size && renderScene(size.width, size.height)}
    </div>
  )

  function renderScene(width: number, height: number) {
    const { spots, ground, basket, scale } = planHarvest(width, height)
    const time = still ? sceneMs : ms
    const visible = Math.min(count, most)
    return (
      <>
        <Meadow
          width={width}
          height={height}
          top={height * 0.42}
          clouds={height > 260}
        />
        <svg width={width} height={height} className="absolute inset-0">
          <defs>
            {/* Кріт виростає з нори: усе, що нижче за неї, не видно. */}
            <clipPath id="mole-ground">
              <rect width={width} height={ground + 4 * scale} />
            </clipPath>
          </defs>
          {spots.map((x, i) => {
            const up = ease((time - i * 150) / 700)
            return (
              <g key={x}>
                <Hole x={x} y={ground} radius={62 * scale} />
                <g clipPath="url(#mole-ground)">
                  <g
                    data-mole={up}
                    transform={`translate(${x} ${ground + (1 - up) * 84 * scale}) scale(${scale})`}
                  >
                    <Mole mood={i % 2 ? 'happy' : 'sly'} />
                    <g transform="translate(38 -30) rotate(20) scale(.9)">
                      <Carrot />
                    </g>
                  </g>
                </g>
                <path
                  d={`M${x - 50 * scale} ${ground + 3}q${50 * scale} ${16 * scale} ${100 * scale} 0v${8 * scale}q${-50 * scale} ${14 * scale} ${-100 * scale} 0z`}
                  className="fill-hill-near"
                />
              </g>
            )
          })}
          <g transform={`translate(${basket.x} ${basket.y}) scale(${scale})`}>
            {Array.from({ length: visible }, (_, i) => {
              // Остання морквина лежить на місці до 2,2 с.
              const fall = ease((time - 300 - (i * 1300) / visible) / 600)
              return (
                <g
                  key={i}
                  opacity={Math.min(1, fall * 4)}
                  transform={`translate(${-58 + (i % row) * 29} ${-62 - Math.floor(i / row) * 24 - (1 - fall) * 90}) rotate(${((i * 37) % 50) - 25})`}
                >
                  <Carrot />
                </g>
              )
            }).reverse()}
            <path
              d="M-84-56h168l-13 92h-142z"
              fill="#d9a066"
              stroke="#161a3a"
              strokeWidth="3"
            />
            <path d="M-79-28h158M-75 4h150" stroke="#8a5a34" strokeWidth="5" />
            {count > most && (
              <>
                <rect
                  x="-26"
                  y="-34"
                  width="52"
                  height="40"
                  rx="9"
                  fill="#fff"
                  stroke="#161a3a"
                  strokeWidth="2.5"
                />
                <text
                  y="-5"
                  textAnchor="middle"
                  fontSize="25"
                  fontWeight="700"
                  fill="#161a3a"
                >
                  {count}
                </text>
              </>
            )}
          </g>
        </svg>
      </>
    )
  }
}
