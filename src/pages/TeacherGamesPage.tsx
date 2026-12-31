import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { isUuid } from '../../supabase/functions/invite-user/account.ts'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { FormMessage } from '../features/auth/FormMessage'
import { homeworkLink } from '../features/homework/homeworkStyles'
import { newDraft, toDraft, toGame } from '../features/studio/editor/draft'
import { GameForm } from '../features/studio/editor/GameForm'
import { GameLink } from '../features/studio/GameLink'
import { GamePreview } from '../features/studio/GamePreview'
import {
  archiveGame,
  copyGame,
  fetchGames,
  type SavedGame,
} from '../features/studio/games'

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div>
      <FormMessage error="Не вдалося завантажити ігри. Перевірте інтернет." />
      <div className="mt-3">
        <Button variant="outline" onClick={onRetry}>
          Спробувати ще раз
        </Button>
      </div>
    </div>
  )
}

function BalloonsPicture() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 110"
      className="w-full rounded-10 bg-photo"
    >
      <path
        d="M75 60v46M130 58v48M185 64v42"
        stroke="#161a3a"
        strokeWidth="2"
      />
      <ellipse cx="75" cy="38" rx="21" ry="26" fill="#e5383b" />
      <ellipse cx="130" cy="34" rx="21" ry="26" fill="#2540cf" />
      <ellipse cx="185" cy="42" rx="21" ry="26" fill="#ffd23f" />
    </svg>
  )
}

export function TeacherGamesPage() {
  // undefined — ще завантажується, null — не вдалося.
  const [games, setGames] = useState<SavedGame[] | null>()
  const [preview, setPreview] = useState<SavedGame>()
  const [linkId, setLinkId] = useState<string>()
  const [removing, setRemoving] = useState<SavedGame>()
  const [copying, setCopying] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const toast = useToast()

  const linked = games?.find(({ id }) => id === linkId)

  const load = useCallback(() => fetchGames().then(setGames), [])
  useEffect(() => {
    void load()
  }, [load])

  async function copy(game: SavedGame) {
    if (copying) return
    setCopying(game.id)
    const failed = await copyGame(game.id, crypto.randomUUID())
    if (!failed) await load()
    setCopying(undefined)
    toast(failed ?? 'Гру скопійовано.')
  }

  async function remove() {
    if (!removing || busy) return
    setBusy(true)
    setError(undefined)
    const failed = await archiveGame(removing.id)
    setBusy(false)
    if (failed) return setError(failed)
    setRemoving(undefined)
    toast('Гру прибрано.')
    await load()
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-h2">Мої ігри</h1>
        <Link to="new" className={homeworkLink}>
          Створити гру
        </Link>
      </header>
      {games === undefined && <p role="status">Завантаження…</p>}
      {games === null && (
        <LoadFailed
          onRetry={() => {
            setGames(undefined)
            void load()
          }}
        />
      )}
      {games?.length === 0 && (
        <p className="text-dim">
          Ігор ще немає. Створіть першу: достатньо кількох прикладів.
        </p>
      )}
      {!!games?.length && (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {games.map((game) => (
            <li
              key={game.id}
              className="flex min-w-0 flex-col rounded-14 border-2 border-line bg-white p-4"
            >
              <BalloonsPicture />
              <h2 className="mt-3 text-lead font-bold wrap-anywhere">
                {game.title}
              </h2>
              <p className="text-small text-dim">
                Повітряні кульки · завдань: {game.questions.length}
              </p>
              {game.linkCode && (
                <p className="mt-2">
                  <Badge tone="mint">Посилання ввімкнено</Badge>
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Button
                  aria-label={`Переглянути «${game.title}»`}
                  onClick={() => setPreview(game)}
                >
                  Переглянути
                </Button>
                <Button
                  variant="outline"
                  aria-label={`Посилання на «${game.title}»`}
                  onClick={() => setLinkId(game.id)}
                >
                  Посилання
                </Button>
                <Link
                  to={`${game.id}/edit`}
                  aria-label={`Змінити «${game.title}»`}
                  className={homeworkLink}
                >
                  Змінити
                </Link>
                <Button
                  variant="outline"
                  loading={copying === game.id}
                  aria-label={`Копіювати «${game.title}»`}
                  onClick={() => void copy(game)}
                >
                  Копіювати
                </Button>
                <Button
                  variant="danger"
                  aria-label={`Прибрати «${game.title}»`}
                  onClick={() => {
                    setError(undefined)
                    setRemoving(game)
                  }}
                >
                  Прибрати
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {preview && (
        <GamePreview
          game={toGame(preview.title, preview.settings, preview.questions)}
          onClose={() => setPreview(undefined)}
        />
      )}
      {linked && (
        <GameLink
          game={linked}
          onClose={() => setLinkId(undefined)}
          onChange={(linkCode) =>
            setGames((all) =>
              all?.map((game) =>
                game.id === linked.id ? { ...game, linkCode } : game,
              ),
            )
          }
        />
      )}
      <Modal
        open={!!removing}
        title="Прибрати гру?"
        onClose={() => {
          if (!busy) setRemoving(undefined)
        }}
        actions={
          <>
            <Button variant="danger" loading={busy} onClick={remove}>
              Прибрати
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRemoving(undefined)}
            >
              Скасувати
            </Button>
          </>
        }
      >
        <p className="wrap-anywhere">
          «{removing?.title}» зникне зі списку. Повернути її на сайті не можна.
          {removing?.linkCode &&
            ' Посилання для учнів теж перестане працювати.'}
        </p>
        <FormMessage error={error} />
      </Modal>
    </div>
  )
}

function EditGame({ gameId }: { gameId: string }) {
  // undefined — ще завантажується, null — не вдалося, порожньо — гри немає.
  const [games, setGames] = useState<SavedGame[] | null>()
  const load = useCallback(
    () =>
      isUuid(gameId)
        ? fetchGames(gameId).then(setGames)
        : Promise.resolve([]).then(setGames),
    [gameId],
  )
  useEffect(() => {
    void load()
  }, [load])

  if (games === undefined) return <p role="status">Завантаження…</p>
  if (games === null) {
    return (
      <LoadFailed
        onRetry={() => {
          setGames(undefined)
          void load()
        }}
      />
    )
  }
  if (!games.length) return <p>Такої гри немає або її прибрали.</p>
  const [{ title, settings, questions }] = games
  return <GameForm id={gameId} initial={toDraft(title, settings, questions)} />
}

function NewGame() {
  const [draft] = useState(newDraft)
  return <GameForm initial={draft} />
}

export function TeacherGameFormPage() {
  const { gameId } = useParams()
  return (
    <div className="grid min-w-0 gap-5">
      <Link
        to="/teacher/games"
        className={`${homeworkLink} justify-self-start`}
      >
        До моїх ігор
      </Link>
      <h1 className="font-heading text-h2">
        {gameId ? 'Змінити гру' : 'Нова гра'}
      </h1>
      {gameId ? <EditGame key={gameId} gameId={gameId} /> : <NewGame />}
    </div>
  )
}
