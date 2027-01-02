import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { copySet, newId, type QuestionSet } from '../authoring/model'
import { parseSet } from '../authoring/parse'
import type { DraftStore, Repository } from '../authoring/repository'
import { Broken } from '../editor/Broken'
import { ErrorBox } from '../editor/EditorHeader'
import { saveMessages } from '../editor/Guards'
import { LocalNotice } from '../editor/LocalNotice'
import { titlesOf } from '../editor/SharedNotice'
import { TeachShell } from '../editor/TeachShell'
import { when } from '../editor/time'
import { useLibrary } from '../editor/useLibrary'
import { useNews } from '../editor/useNews'
import { newestOnly } from '../editor/newestOnly'
import { plural } from '../play/plural'
import { Button } from '../ui/Button'
import { buttonClass } from '../ui/buttonStyles'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Menu, menuItemClass } from '../ui/Menu'
import { Modal } from '../ui/Modal'
import { useOnce } from '../ui/useOnce'
import { LibraryState } from './LibraryState'
import { questionsWord } from './words'

export function MySetsPage({
  repository,
  drafts,
}: {
  repository: Repository
  drafts: DraftStore
}) {
  const { library, reload } = useLibrary(repository)
  const ready = typeof library === 'object' ? library : undefined
  const { tell, element } = useNews()
  const navigate = useNavigate()
  const [failure, setFailure] = useState('')
  const [deleting, setDeleting] = useState<QuestionSet>()
  const [changed, setChanged] = useState(false)
  const { busy, once } = useOnce()
  const ask = (set?: QuestionSet, changed = false) => {
    setDeleting(set)
    setChanged(changed)
  }
  const gamesOf = (set?: QuestionSet) =>
    ready?.games.filter(({ setId }) => setId === set?.id) ?? []
  const unsaved = useMemo(
    () =>
      ready
        ? newestOnly(drafts.list('set')).flatMap(({ id, at, value: raw }) => {
            const value = parseSet(raw)
            return value ? [{ id, at, value }] : []
          })
        : [],
    [ready, drafts],
  )
  const onlyDrafts = unsaved.filter(
    ({ id }) => !ready?.sets.some((set) => set.id === id),
  )

  async function duplicate(set: QuestionSet) {
    const copy = copySet(set)
    const result = await repository.save({ set: copy })
    if (!result.ok) return setFailure(saveMessages[result.problem])
    setFailure('')
    await reload()
    tell(`Створено набір «${copy.title}».`)
  }
  async function remove(set: QuestionSet) {
    const result = await repository.removeSet(set)
    if (!result.ok && result.problem === 'conflict') {
      const newer = (await reload())?.sets.find(({ id }) => id === set.id)
      // Нова версія — нове запитання. Стара згода її не стосується.
      ask(newer, !!newer)
      if (!newer) setFailure('Цей набір вже видалили в іншій вкладці.')
      return
    }
    ask()
    if (!result.ok) return setFailure(saveMessages[result.problem])
    setFailure('')
    drafts.remove('set', set.id)
    await reload()
    tell(`Набір «${set.title || 'Без назви'}» видалено.`, true)
  }
  const used = gamesOf(deleting)

  return (
    <TeachShell tabs>
      <title>Набори · Math Studio</title>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.625rem] sm:text-3xl">Набори</h1>
        <div className="grid w-full sm:w-auto">
          <Button onClick={() => void navigate(`/teach/sets/${newId()}?new=1`)}>
            <Icon name="plus" />
            Створити набір
          </Button>
        </div>
      </div>
      <p className="mb-5 max-w-[65ch] text-dim">
        Завдання, з яких можна зробити кілька різних ігор.
      </p>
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
          {!ready.sets.length && !onlyDrafts.length && (
            <Card>
              <p className="text-lg font-semibold">Тут будуть ваші завдання</p>
              <p className="mt-1 text-dim">
                Набір зʼявляється і тоді, коли ви створюєте гру.
              </p>
            </Card>
          )}
          <ul className="grid gap-4 md:grid-cols-2">
            {onlyDrafts.map(({ id, at, value }) => (
              <li
                key={id}
                className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card p-4"
              >
                <span className="mr-auto min-w-0 wrap-anywhere">
                  <b>{value.title || 'Без назви'}</b>
                  <span className="block text-sm text-dim">
                    Не збережено. Чернетка: {when(at)}
                  </span>
                </span>
                <Link
                  to={`/teach/sets/${id}?new=1`}
                  className={buttonClass('outline')}
                >
                  Продовжити
                  <span className="sr-only">
                    : {value.title || 'Без назви'}
                  </span>
                </Link>
              </li>
            ))}
            {ready.sets.map((set) => {
              const title = set.title || 'Без назви'
              const games = gamesOf(set)
              const count = set.questions.length
              return (
                <li key={set.id} className="grid">
                  <article
                    aria-label={title}
                    className="flex flex-col rounded-[14px] border border-line bg-card p-4"
                  >
                    <h2 className="text-lg wrap-anywhere">{title}</h2>
                    <p className="mt-1 text-sm wrap-anywhere text-dim">
                      {count} {plural(count, questionsWord)}.{' '}
                      {games.length
                        ? `Є в іграх: ${titlesOf(games)}`
                        : 'Ігор ще немає'}
                    </p>
                    {unsaved.some(({ id }) => id === set.id) && (
                      <p className="mt-2 text-sm">Є незбережені зміни.</p>
                    )}
                    <div className="mt-auto flex gap-2 pt-4">
                      <span className="grid flex-auto">
                        <Link
                          to={`/teach/games/new?set=${set.id}`}
                          className={buttonClass()}
                        >
                          Створити гру
                          <span className="sr-only">: {title}</span>
                        </Link>
                      </span>
                      <span className="grid flex-auto">
                        <Link
                          to={`/teach/sets/${set.id}`}
                          className={buttonClass('outline')}
                        >
                          Змінити
                          <span className="sr-only">: {title}</span>
                        </Link>
                      </span>
                      <Menu label={`Ще дії: ${title}`}>
                        <button
                          type="button"
                          className={menuItemClass}
                          onClick={() => void duplicate(set)}
                        >
                          <Icon name="copy" />
                          Дублювати
                        </button>
                        <button
                          type="button"
                          className={`${menuItemClass} text-bad`}
                          onClick={() => ask(set)}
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
            <LocalNotice>
              <p className="mt-1">
                Копію у файл можна зробити на сторінці «Мої ігри».
              </p>
            </LocalNotice>
          </div>
        </>
      )}
      <Modal
        open={!!deleting}
        onClose={() => {
          if (!busy) ask()
        }}
        title={
          used.length
            ? 'Набір ще потрібен'
            : `Видалити набір «${deleting?.title || 'Без назви'}»?`
        }
        actions={
          used.length ? (
            <Button onClick={() => ask()}>Зрозуміло</Button>
          ) : (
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
                  if (!busy) ask()
                }}
              >
                Скасувати
              </Button>
            </>
          )
        }
      >
        {changed && !used.length && (
          <p role="alert" className="mb-2 font-semibold">
            Набір щойно змінили в іншій вкладці. Нічого не видалено. Видалити
            разом із новими змінами?
          </p>
        )}
        <p className="wrap-anywhere">
          {used.length
            ? `Ці завдання є в іграх: ${titlesOf(used)}. Спершу видаліть їх.`
            : 'Повернути його не вийде.'}
        </p>
      </Modal>
    </TeachShell>
  )
}
