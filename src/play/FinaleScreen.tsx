import { Suspense, useEffect } from 'react'
import type { FinaleProps, Template } from '../templates/template'
import { Button } from '../ui/Button'
import { FocusHeading } from './FocusHeading'

type FinaleScreenProps = FinaleProps & {
  finale: NonNullable<Template['finale']>
  total: number
  gameTitle: string
}

/** Сцена між останнім завданням і підсумком. Її завжди можна пропустити. */
export function FinaleScreen({
  finale,
  total,
  gameTitle,
  ...scene
}: FinaleScreenProps) {
  const { still, answers, onDone } = scene
  const { title, Scene } = finale

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onDone()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onDone])

  return (
    <main
      data-game-paused={scene.paused ? true : undefined}
      className="flex min-h-dvh flex-col bg-sky text-on-sky"
    >
      <title>{`${gameTitle} · Math Studio`}</title>
      <div className="px-4 pt-6 text-center short:pt-2">
        <FocusHeading className="text-3xl sm:text-5xl short:text-2xl">
          {title}
        </FocusHeading>
        <p className="mt-2 sm:text-lg short:mt-0">
          Правильних відповідей: {answers.length} з {total}
        </p>
      </div>
      <div className="relative min-h-40 flex-1">
        <Suspense>
          <Scene {...scene} />
        </Suspense>
      </div>
      <div className="grid justify-center bg-card px-4 py-3 short:py-1">
        <Button onClick={onDone}>{still ? 'До підсумку' : 'Пропустити'}</Button>
      </div>
    </main>
  )
}
