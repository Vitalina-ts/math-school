import { useEffect } from 'react'
import { MathText } from '../../math/MathText'
import { visibleLength } from '../../math/parseMath'
import { useFit } from '../../math/useFit'
import type { FinaleProps } from '../template'
import { gap, locoSize } from './yard'
import { Loco, onRails, Rail, Wagon, wagonFull } from './parts'
import { useClock } from '../../ui/useClock'
import { useSize } from '../../ui/useSize'

const sceneMs = 3000

/** Потяг вирушає з усіма зібраними вагонами. */
export function Departure({ still, paused, answers, onDone }: FinaleProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  useFit(ref, 'departure')
  const ms = useClock('departure', !still && !paused, sceneMs)
  const over = ms >= sceneMs
  useEffect(() => {
    if (over) onDone()
  }, [over, onDone])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-departure
      className="absolute inset-0 overflow-hidden text-on-sky"
    >
      {size && renderScene(size.width, size.height)}
    </div>
  )

  function renderScene(width: number, height: number) {
    const small = width < 640 || height < 260
    const wagon = {
      x: 0,
      width: small ? 84 : 130,
      height: small ? 42 : 58,
      wheel: small ? 6 : 9,
    }
    const slot = wagon.width + gap
    const scale = small ? 0.95 : 1.5
    const locoWidth = locoSize.width * scale
    const rail = height * 0.68
    // Спершу видно голову потяга, а далі повз проїжджає весь склад.
    const head = width - 16
    const way = answers.length * slot + locoWidth + width
    const passed = (ms / sceneMs) ** 2 * way
    const longest = Math.max(...answers.map(visibleLength))
    const font = Math.max(
      12,
      Math.min(small ? 20 : 28, (wagon.width - 16) / (longest * 0.72)),
    )
    return (
      <>
        <span
          className="absolute inset-x-0 bottom-0 bg-grass"
          style={{ top: rail - 24 }}
        />
        <svg width={width} height={height} className="absolute inset-0">
          <Rail d={`M0 ${rail}H${width}`} />
        </svg>
        <span
          className="absolute top-0 left-0 block"
          style={onRails(
            { x: head - locoWidth / 2 + passed, y: rail, angle: 0, opacity: 1 },
            locoWidth,
            locoSize.height * scale,
          )}
        >
          <Loco steam={!still} />
        </span>
        {answers.map((answer, i) => (
          <span
            key={i}
            className="absolute top-0 left-0 block"
            style={onRails(
              {
                x: head - locoWidth - i * slot - slot / 2 + passed,
                y: rail,
                angle: 0,
                opacity: 1,
              },
              wagon.width,
              wagonFull({ wagon }),
            )}
          >
            <Wagon place={i} number={i} yard={{ wagon }}>
              <span
                className="font-heading leading-tight font-bold wrap-anywhere [&_.katex]:text-[1.25em]!"
                style={{ fontSize: `calc(${font}px * var(--fit, 1))` }}
              >
                <MathText>{answer}</MathText>
              </span>
            </Wagon>
          </span>
        ))}
      </>
    )
  }
}
