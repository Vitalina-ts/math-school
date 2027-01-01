import { useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { newGame, newSet } from '../authoring/model'
import { isGameId } from '../authoring/parse'
import type { DraftStore, Repository } from '../authoring/repository'
import { GameEditor } from '../editor/GameEditor'
import { TeachShell } from '../editor/TeachShell'
import { findTemplate, templates } from '../templates/registry'
import { buttonClass } from '../ui/buttonStyles'
import { LibraryState } from './LibraryState'
import { Message } from './Message'
import { useRecord } from './useRecord'

type Props = { repository: Repository; drafts: DraftStore }

export function GameEditorPage(props: Props) {
  const { id = '' } = useParams()
  // Інша гра — інший редактор, без залишків попередньої.
  return <EditedGame key={id} id={id} {...props} />
}

function EditedGame({ id, repository, drafts }: Props & { id: string }) {
  const [params] = useSearchParams()
  const template = params.get('template')
  const setId = params.get('set')
  const load = useCallback(async () => {
    const { games, sets } = await repository.load()
    const game = games.find((one) => one.id === id)
    const set = sets.find((one) => one.id === (game?.setId ?? setId))
    if (game) return set && { saved: { game, set }, games }
    // Нової гри в сховищі ще немає: її створює адреса з вибраним шаблоном.
    if (!isGameId(id) || !template || !findTemplate(template)) return
    if (setId && !set) return
    const tasks = set ?? newSet()
    return {
      saved: {
        game: newGame(template, tasks.id, id, set?.title),
        set: tasks,
      },
      games,
    }
  }, [id, template, setId, repository])
  const { state, retry } = useRecord(load)

  if (state === 'missing')
    return (
      <Message title="Гру не знайдено">
        <p>
          Можливо, її видалили або створили в іншому браузері. Ігри зберігаються
          лише там, де їх зробили.
        </p>
        <Link to="/teach/games" className={buttonClass()}>
          Мої ігри
        </Link>
      </Message>
    )
  if (typeof state === 'string')
    return (
      <TeachShell>
        <title>Редактор гри · Math Studio</title>
        <LibraryState state={state} onRetry={retry} />
      </TeachShell>
    )
  return (
    <GameEditor
      {...state.value}
      templates={templates}
      repository={repository}
      drafts={drafts}
    />
  )
}
