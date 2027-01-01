import { useState } from 'react'
import type { Game } from '../engine/game'
import type { Template } from '../templates/template'
import { Round } from './Round'
import { StartScreen } from './StartScreen'
import { useSystemStill } from './useSystemStill'

type GamePlayerProps = {
  game: Game
  /** Вигляд гри. Плеєр не знає, який саме. */
  template: Template
}

/** Гра від початкового екрана до підсумку. Нічого не зберігає й не надсилає. */
export function GamePlayer({ game, template }: GamePlayerProps) {
  const [still, setStill] = useState(game.settings.still)
  const settings = game.templateSettings ?? {}
  const systemStill = useSystemStill()
  // Кожне проходження має свій номер, щоб нове починалося з чистого аркуша.
  const [round, setRound] = useState<{ id: number; game?: Game }>({ id: 0 })

  const start = (next: Game) => setRound({ id: round.id + 1, game: next })

  if (!round.game) {
    return (
      <StartScreen
        game={game}
        template={template}
        returned={round.id > 0}
        still={still}
        systemStill={systemStill}
        settings={settings}
        onStillChange={setStill}
        onStart={() => start(game)}
      />
    )
  }
  return (
    <Round
      key={round.id}
      run={round.id}
      game={round.game}
      template={template}
      still={still || systemStill}
      settings={settings}
      onRestart={() => start(game)}
      onRepeat={start}
      onExit={() => setRound({ id: round.id })}
    />
  )
}
