import { Cargo, colorOf, Flag, Loco } from './parts'

export type Coupled = { questionId: string; place: number; onTime: boolean }

const step = 32

/** Увесь потяг маленьким: скільки вже зібрано. */
export function Consist({ wagons, max }: { wagons: Coupled[]; max: number }) {
  const hidden = Math.max(0, wagons.length - max)
  const shown = wagons.slice(hidden)
  const width = shown.length * step
  return (
    <p className="flex items-end gap-2 font-semibold text-on-sky">
      <span className="sr-only">Вагонів у потязі: {wagons.length}</span>
      <span aria-hidden="true" className="hidden sm:block">
        Ваш потяг
      </span>
      {hidden > 0 && <span aria-hidden="true">+{hidden}</span>}
      <span aria-hidden="true" className="flex items-end">
        <svg width={width} height="38" className="overflow-visible">
          {shown.map(({ questionId, place, onTime }, i) => {
            const x = i * step
            return (
              <g key={questionId} data-wagon>
                <g transform={`translate(${x + 14} 17) scale(.6)`}>
                  <Cargo number={hidden + i} x={0} y={0} />
                </g>
                {onTime && (
                  <g transform={`translate(${x + 4} 17) scale(.6)`}>
                    <Flag x={0} y={0} />
                  </g>
                )}
                <rect
                  x={x + 1}
                  y="16"
                  width="26"
                  height="15"
                  rx="3"
                  fill={colorOf(place).fill}
                  stroke="currentColor"
                  strokeWidth="1.500"
                />
                {[7, 21].map((wheel) => (
                  <circle
                    key={wheel}
                    cx={x + wheel}
                    cy="33"
                    r="4"
                    fill="#161a3a"
                    stroke="currentColor"
                  />
                ))}
              </g>
            )
          })}
        </svg>
        <span className="block h-9 w-11">
          <Loco />
        </span>
      </span>
    </p>
  )
}
