import { useSize } from '../../ui/useSize'
import type { StageProps } from '../template'
import { crowdOf, readSigns } from './burrows'
import { Field } from './Field'
import { planField } from './layout'
import { Meadow } from './parts'

export function Stage(props: StageProps) {
  const [ref, size] = useSize<HTMLDivElement>()
  const { questionId, choices, settings, still } = props
  // Без руху видно всіх, хоч би що обрав викладач.
  const crowd = still ? undefined : crowdOf(readSigns(settings), choices.length)
  const plan =
    size &&
    planField(size.width, size.height, choices.length, crowd !== undefined)
  return (
    <div ref={ref} className="absolute inset-0 overflow-hidden">
      {size && plan && (
        <>
          <Meadow
            {...size}
            top={plan.low ? 30 : Math.min(70, size.height * 0.13)}
            clouds={!plan.low}
          />
          {/* Нове завдання — чистий стан. Поворот телефона його не чіпає. */}
          <Field
            key={questionId}
            {...props}
            crowd={crowd}
            width={size.width}
            height={size.height}
            plan={plan}
          />
        </>
      )}
    </div>
  )
}
