import { useEffect, useRef } from 'react'
import { Button } from '../../components/ui/Button'
import type { Game } from './core/game'
import { GamePlayer } from './GamePlayer'

/** Викладач проходить гру так, як її побачить учень. На весь екран. */
export function GamePreview({
  game,
  onClose,
}: {
  game: Game
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])

  return (
    <dialog
      ref={ref}
      aria-label={`Перегляд гри «${game.title}»`}
      // Вікно «Вийти з гри?» усередині теж надсилає ці події.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-lav text-ink"
    >
      <GamePlayer
        game={game}
        intro={
          <div className="mt-5 rounded-10 bg-paper p-4">
            <p className="mb-3">
              Це перегляд: так гру побачить учень. Результат не збережеться.
            </p>
            <Button variant="outline" onClick={() => ref.current?.close()}>
              Закрити перегляд
            </Button>
          </div>
        }
      />
    </dialog>
  )
}
