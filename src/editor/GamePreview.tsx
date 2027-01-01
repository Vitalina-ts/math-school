import { gameDefects } from '../engine/defects'
import type { Game } from '../engine/game'
import { GamePlayer } from '../play/GamePlayer'
import type { Template } from '../templates/template'
import { Button } from '../ui/Button'
import { PreviewContext } from '../ui/preview'

/** Викладач грає так, як гратиме учень. Нічого не зберігає. */
export function GamePreview({
  game,
  template,
  onClose,
}: {
  game: Game
  template: Template
  onClose: () => void
}) {
  const defects = gameDefects(game)
  if (defects.length)
    return (
      <main className="mx-auto grid max-w-xl justify-items-start gap-4 p-6">
        <h1 className="text-2xl">Гру не можна переглянути</h1>
        <ul role="alert">
          {defects.map((one) => (
            <li key={one}>{one}</li>
          ))}
        </ul>
        <Button onClick={onClose}>Повернутися</Button>
      </main>
    )
  return (
    <PreviewContext value={onClose}>
      <GamePlayer game={game} template={template} />
    </PreviewContext>
  )
}
