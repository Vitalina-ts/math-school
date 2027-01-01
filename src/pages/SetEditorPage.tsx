import { useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { newSet } from '../authoring/model'
import { isId } from '../authoring/parse'
import type { DraftStore, Repository } from '../authoring/repository'
import { SetEditor } from '../editor/SetEditor'
import { TeachShell } from '../editor/TeachShell'
import { templates } from '../templates/registry'
import { buttonClass } from '../ui/buttonStyles'
import { LibraryState } from './LibraryState'
import { Message } from './Message'
import { useRecord } from './useRecord'

type Props = { repository: Repository; drafts: DraftStore }

export function SetEditorPage(props: Props) {
  const { id = '' } = useParams()
  return <EditedSet key={id} id={id} {...props} />
}

function EditedSet({ id, repository, drafts }: Props & { id: string }) {
  const [params] = useSearchParams()
  const isNew = params.has('new')
  const load = useCallback(async () => {
    const { games, sets } = await repository.load()
    const saved =
      sets.find((one) => one.id === id) ??
      (isNew && isId(id) ? newSet(id) : undefined)
    return saved && { saved, games }
  }, [id, isNew, repository])
  const { state, retry } = useRecord(load)

  if (state === 'missing')
    return (
      <Message title="Набір не знайдено">
        <p>
          Можливо, його видалили або створили в іншому браузері. Набори
          зберігаються лише там, де їх зробили.
        </p>
        <Link to="/teach/sets" className={buttonClass()}>
          Набори
        </Link>
      </Message>
    )
  if (typeof state === 'string')
    return (
      <TeachShell>
        <title>Набір · Math Studio</title>
        <LibraryState state={state} onRetry={retry} />
      </TeachShell>
    )
  return (
    <SetEditor
      {...state.value}
      templates={templates}
      repository={repository}
      drafts={drafts}
    />
  )
}
