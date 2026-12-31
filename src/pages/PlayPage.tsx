import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '../components/ui/Button'
import type { Game } from '../features/studio/core/game'
import { GamePlayer, Screen } from '../features/studio/GamePlayer'
import { fetchSharedGame } from '../features/studio/games'

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Screen>
      <h1 className="font-heading text-h2">{title}</h1>
      {children}
    </Screen>
  )
}

function SharedGame({ code }: { code: string }) {
  // undefined — ще завантажується, null — не вдалося.
  const [game, setGame] = useState<Game | 'missing' | null>()
  const load = useCallback(() => fetchSharedGame(code).then(setGame), [code])
  useEffect(() => {
    void load()
  }, [load])

  if (game === undefined) {
    return (
      <Screen>
        <p role="status">Завантаження…</p>
      </Screen>
    )
  }
  if (game === null) {
    return (
      <Message title="Гра не завантажилася">
        <p role="alert" className="mt-3 mb-5">
          Перевірте інтернет і спробуйте ще раз.
        </p>
        <Button
          onClick={() => {
            setGame(undefined)
            void load()
          }}
        >
          Спробувати ще раз
        </Button>
      </Message>
    )
  }
  if (game === 'missing') {
    return (
      <Message title="Гру не знайдено">
        <p className="mt-3">
          Посилання вимкнено або в ньому є помилка. Попросіть у викладача нове.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          На головну
        </Link>
      </Message>
    )
  }
  return <GamePlayer game={game} />
}

/** Гра за посиланням викладача. Входу не потребує. */
export function PlayPage() {
  const { code = '' } = useParams()
  return <SharedGame key={code} code={code} />
}
