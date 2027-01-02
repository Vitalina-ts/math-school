import { useEffect } from 'react'
import { useClock } from '../../ui/useClock'
import { useSize } from '../../ui/useSize'
import type { FinaleProps } from '../template'
import { carSize, planScene } from './layout'
import { Car, Road, rivalColors } from './parts'
import { longestStreak, raceAt, readRules } from './race'

const sceneMs = 3000

/** Машини перетинають лінію в порядку відстані. Доїжджають усі. */
export function Finish({
  still,
  paused = false,
  history,
  settings,
  onDone,
}: FinaleProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  const ms = useClock('finish', !still && !paused, sceneMs)
  const over = ms >= sceneMs
  useEffect(() => {
    if (over) onDone()
  }, [over, onDone])

  const rules = readRules(settings)
  const { you, rivals, place } = raceAt(history, history.length, rules)
  // Сортування стале: за нічиєї першим лишається учень, тоді сильніший суперник.
  const order = [
    { color: 'blue' as const, lane: 1, distance: you.distance },
    ...rivals.map((distance, i) => ({
      color: rivalColors[i],
      lane: i * 2,
      distance,
    })),
  ].sort((a, b) => b.distance - a.distance)

  return (
    <div className="absolute inset-0 flex flex-col">
      <p
        data-outcome
        className="px-4 pt-1 pb-3 text-center font-heading text-xl font-bold short:pb-1 short:text-base"
      >
        {!rules.place || !rivals.length
          ? `Найдовша серія: ${longestStreak(history)}`
          : place === 1
            ? 'Ви перші!'
            : `Ваше місце: ${place} з ${rivals.length + 1}`}
      </p>
      <div
        ref={ref}
        aria-hidden="true"
        data-finish={order.map(({ color }) => color).join(' ')}
        className="relative flex-1 overflow-hidden bg-city-sky"
      >
        {size && renderScene(size.width, size.height)}
      </div>
    </div>
  )

  function renderScene(width: number, height: number) {
    const scene = planScene({ width, height })
    const car = {
      width: carSize.width * scene.scale,
      height: carSize.height * scene.scale,
    }
    const line = width * 0.4
    const nearest = line + 24
    const farthest = width - car.width - 8
    const part = still ? 1 : Math.min(1, ms / (sceneMs * 0.8))
    const eased = 1 - (1 - part) ** 2
    const start = -car.width - 8
    const check = scene.lane / 4
    return (
      <>
        <Road
          top={scene.road}
          lane={scene.lane}
          city={scene.city}
          cityTop={0}
          moving={false}
          paused
        />
        <svg width={width} height={height} className="absolute inset-0">
          {Array.from({ length: 24 }, (_, i) => (
            <rect
              key={i}
              x={line + (i % 2) * check}
              y={scene.road + Math.floor(i / 2) * check}
              width={check}
              height={check}
              fill={(i + Math.floor(i / 2)) % 2 ? '#fff' : '#161a3a'}
            />
          ))}
          <g className="text-on-sky">
            <path
              d={`M${line} ${scene.road}V${Math.max(4, scene.road - 60)}`}
              stroke="currentColor"
              strokeWidth="3"
            />
          </g>
          {scene.road > 40 &&
            Array.from({ length: 12 }, (_, i) => (
              <rect
                key={i}
                x={line + 1 + (i % 4) * 9}
                y={Math.max(4, scene.road - 60) + Math.floor(i / 4) * 9}
                width="9"
                height="9"
                fill={(i + Math.floor(i / 4)) % 2 ? '#fff' : '#161a3a'}
              />
            ))}
          {order.map(({ color, lane }, i) => {
            const end =
              farthest -
              ((farthest - nearest) * i) / Math.max(1, order.length - 1)
            return (
              <g
                key={color}
                data-car={color}
                transform={`translate(${start + (end - start) * eased} ${scene.road + scene.lane * (lane + 0.5) - car.height * 0.56}) scale(${scene.scale})`}
              >
                <Car color={color} turning={!still} paused={paused} />
                {color === 'blue' && (
                  <text
                    x="-8"
                    y="46"
                    textAnchor="end"
                    fontSize={15 / scene.scale}
                    fontWeight="700"
                    fill="#ffd23f"
                  >
                    Ви ▸
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </>
    )
  }
}
