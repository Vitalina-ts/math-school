import type { ReactNode } from 'react'
import type { SavedGame } from '../authoring/model'

export const titlesOf = (games: SavedGame[]) =>
  games.map(({ title }) => `«${title.trim() || 'Без назви'}»`).join(', ')

/** Правка спільних завдань змінює й інші ігри: про це кажемо до правки. */
export function SharedNotice({
  games,
  children,
}: {
  games: SavedGame[]
  children?: ReactNode
}) {
  if (!games.length) return
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-card p-4">
      <p className="min-w-0 wrap-anywhere">
        <b>Ці завдання спільні.</b> Зміни зʼявляться і тут: {titlesOf(games)}.
      </p>
      {children}
    </div>
  )
}
