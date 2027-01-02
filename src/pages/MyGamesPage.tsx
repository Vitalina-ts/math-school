import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { copyGame, type QuestionSet, type SavedGame } from '../authoring/model'
import { parseGameWithSet } from '../authoring/parse'
import { describe, errorsOnly, gameProblems } from '../authoring/problems'
import type { DraftStore, Repository } from '../authoring/repository'
import { BackupPanel } from '../editor/BackupPanel'
import { Broken } from '../editor/Broken'
import { ErrorBox } from '../editor/EditorHeader'
import { saveMessages } from '../editor/Guards'
import { LocalNotice } from '../editor/LocalNotice'
import { TeachShell } from '../editor/TeachShell'
import { when } from '../editor/time'
import { useLibrary } from '../editor/useLibrary'
import { useNews } from '../editor/useNews'
import { newestOnly } from '../editor/newestOnly'
import { useTools } from '../editor/useTools'
import { plural } from '../play/plural'
import { findTemplate, templates } from '../templates/registry'
import { Button } from '../ui/Button'
import { buttonClass } from '../ui/buttonStyles'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Menu, menuItemClass } from '../ui/Menu'
import { Modal } from '../ui/Modal'
import { useOnce } from '../ui/useOnce'
import { LibraryState } from './LibraryState'
import { questionsWord } from './words'

/** Версії, які людина бачила, коли відкрила вікно. */
type Deleting = { game: SavedGame; set?: QuestionSet; changed?: true }

export function MyGamesPage({
  repository,
  drafts,
}: {
  repository: Repository
  drafts: DraftStore
}) {
  const { library, reload } = useLibrary(repository)
  const ready = typeof library === 'object' ? library : undefined
  const tools = useTools(ready?.sets)
  const { tell, element } = useNews()
  const [failure, setFailure] = useState('')
  const [deleting, setDeleting] = useState<Deleting>()
  const { busy, once } = useOnce()
  const [withSet, setWithSet] = useState(false)

  // Чернетки читаємо разом зі списком: їх пише редактор.
  const unsaved = useMemo(
    () =>
      ready
        ? newestOnly(drafts.list('game')).flatMap(({ id, at, value: raw }) => {
            const value = parseGameWithSet(raw)
            return value ? [{ id, at, value }] : []
          })
        : [],
    [ready, drafts],
  )
  const onlyDrafts = unsaved.filter(
    ({ id }) => !ready?.games.some((game) => game.id === id),
  )
  const unsavedSets = useMemo(
    () => !!ready && drafts.list('set').length > 0,
    [ready, drafts],
  )

  async function duplicate(game: SavedGame) {
    const set = ready?.sets.find(({ id }) => id === game.setId)
    if (!set) return
    const copy = copyGame({ game, set })
    const result = await repository.save(copy)
    if (!result.ok) return setFailure(saveMessages[result.problem])
    setFailure('')
    await reload()
    tell(`Створено гру «${copy.game.title}» з окремими завданнями.`)
  }
  const ask = (game: SavedGame, sets: QuestionSet[], changed?: true) => {
    setWithSet(false)
    setDeleting({
      game,
      set: sets.find(({ id }) => id === game.setId),
      changed,
    })
  }
  async function remove({ game, set }: Deleting) {
    const result = await repository.removeGame(game, withSet ? set : undefined)
    if (!result.ok && result.problem === 'conflict') {
      const now = await reload()
      const newer = now?.games.find(({ id }) => id === game.id)
      // Нова версія — нове запитання. Стара згода її не стосується.
      if (now && newer) return ask(newer, now.sets, true)
      setDeleting(undefined)
      return setFailure('Цю гру вже видалили в іншій вкладці.')
    }
    setDeleting(undefined)
    if (!result.ok) return setFailure(saveMessages[result.problem])
    setFailure('')
    drafts.remove('game', game.id)
    await reload()
    tell(`Гру «${game.title || 'Без назви'}» видалено.`, true)
  }
  const isShared = (game?: SavedGame) =>
    ready?.games.some(
      ({ id, setId }) => setId === game?.setId && id !== game?.id,
    )

  return (
    <TeachShell tabs>
      <title>Мої ігри · Math Studio</title>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.625rem] sm:text-3xl">Мої ігри</h1>
        <div className="grid w-full sm:w-auto">
          <Link to="/teach/games/new" className={buttonClass()}>
            <Icon name="plus" />
            Створити гру
          </Link>
        </div>
      </div>
      {element}
      <div role="alert" className="mb-5 empty:hidden">
        {failure && <ErrorBox>{failure}</ErrorBox>}
      </div>
      {!ready ? (
        <LibraryState
          state={library === 'failed' ? 'failed' : 'loading'}
          onRetry={() => void reload()}
        />
      ) : (
        <>
          <Broken
            keys={ready.broken}
            repository={repository}
            onRemoved={(text) => void reload().then(() => tell(text, true))}
          />
          {onlyDrafts.length > 0 && (
            <section aria-labelledby="unsaved" className="mb-6">
              <h2 id="unsaved" className="mb-3 text-lg">
                Не збережено
              </h2>
              <ul className="grid gap-2">
                {onlyDrafts.map(({ id, at, value }) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-card p-3 pl-4"
                  >
                    <span className="min-w-0 wrap-anywhere">
                      <b>{value.game.title || 'Без назви'}</b>
                      <span className="block text-sm text-dim">
                        Чернетка: {when(at)}
                      </span>
                    </span>
                    <Link
                      to={`/teach/games/${id}?template=${value.game.template}`}
                      className={buttonClass('outline')}
                    >
                      Продовжити
                      <span className="sr-only">
                        : {value.game.title || 'Без назви'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!ready.games.length && !onlyDrafts.length && (
            <Card>
              <p className="text-lg font-semibold">Тут будуть ваші ігри</p>
              <p className="mt-1 text-dim">
                Оберіть шаблон, введіть приклади й відповіді, і гра готова.
              </p>
            </Card>
          )}
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {ready.games.map((game) => {
              const template = findTemplate(game.template)
              const set = ready.sets.find(({ id }) => id === game.setId)
              const title = game.title || 'Без назви'
              const count = set?.questions.length ?? 0
              const errors =
                set && tools
                  ? errorsOnly(gameProblems({ game, set }, templates, tools))
                  : []
              return (
                <li key={game.id} className="grid">
                  <article
                    aria-label={title}
                    className="flex flex-col rounded-[14px] border border-line bg-card p-4"
                  >
                    {template && <template.Cover />}
                    <h2 className="mt-3 text-lg wrap-anywhere">{title}</h2>
                    <p className="mt-1 text-sm text-dim">
                      {template?.name ?? 'Невідома гра'}, {count}{' '}
                      {plural(count, questionsWord)}
                    </p>
                    {!set ? (
                      <p className="mt-2 text-sm text-bad">
                        Завдань цієї гри не знайдено.
                      </p>
                    ) : (
                      errors.length > 0 && (
                        <p className="mt-2 text-sm">
                          <b className="mr-1.5 rounded-md bg-bad-soft px-2 py-0.5 text-bad">
                            Не завершено
                          </b>
                          {describe(errors[0], set)}
                        </p>
                      )
                    )}
                    {unsaved.some(({ id }) => id === game.id) && (
                      <p className="mt-2 text-sm">Є незбережені зміни.</p>
                    )}
                    <div className="mt-auto flex gap-2 pt-4">
                      {set && tools && !errors.length && (
                        <span className="grid flex-1">
                          <Link
                            to={`/play/my/${game.id}`}
                            className={buttonClass()}
                          >
                            <Icon name="play" filled />
                            Запустити
                            <span className="sr-only">: {title}</span>
                          </Link>
                        </span>
                      )}
                      {set && (
                        <span className="grid flex-1">
                          <Link
                            to={`/teach/games/${game.id}`}
                            className={buttonClass('outline')}
                          >
                            Змінити
                            <span className="sr-only">: {title}</span>
                          </Link>
                        </span>
                      )}
                      <Menu label={`Ще дії: ${title}`}>
                        {set && (
                          <>
                            <button
                              type="button"
                              className={menuItemClass}
                              onClick={() => void duplicate(game)}
                            >
                              <Icon name="copy" />
                              Дублювати
                            </button>
                            <Link
                              to={`/teach/games/new?set=${set.id}`}
                              className={menuItemClass}
                            >
                              <Icon name="plus" />
                              Ще одна гра з цими завданнями
                            </Link>
                          </>
                        )}
                        <button
                          type="button"
                          className={`${menuItemClass} text-bad`}
                          onClick={() => ask(game, ready.sets)}
                        >
                          <Icon name="trash" />
                          Видалити
                        </button>
                      </Menu>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
          <div className="mt-6">
            <LocalNotice />
          </div>
          <BackupPanel
            library={ready}
            unsaved={unsaved.length > 0 || unsavedSets}
            repository={repository}
            onRestored={(text) => void reload().then(() => tell(text, true))}
          />
        </>
      )}
      <Modal
        open={!!deleting}
        onClose={() => {
          if (!busy) setDeleting(undefined)
        }}
        title={`Видалити гру «${deleting?.game.title || 'Без назви'}»?`}
        actions={
          <>
            <Button
              variant="danger"
              aria-disabled={busy}
              onClick={() => deleting && void once(() => remove(deleting))}
            >
              Видалити
            </Button>
            <Button
              variant="outline"
              aria-disabled={busy}
              onClick={() => {
                if (!busy) setDeleting(undefined)
              }}
            >
              Скасувати
            </Button>
          </>
        }
      >
        {deleting?.changed && (
          <p role="alert" className="mb-2 font-semibold">
            Гру або її завдання щойно змінили в іншій вкладці. Нічого не
            видалено. Видалити разом із новими змінами?
          </p>
        )}
        <p>Повернути її не вийде.</p>
        {isShared(deleting?.game) ? (
          <p className="mt-2">Завдання лишаться: вони потрібні іншій грі.</p>
        ) : (
          <label className="mt-2 flex min-h-12 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={withSet}
              onChange={(event) => setWithSet(event.target.checked)}
              className="size-5 shrink-0 accent-blue"
            />
            Видалити й завдання. Інакше вони лишаться в «Наборах»
          </label>
        )}
      </Modal>
    </TeachShell>
  )
}
