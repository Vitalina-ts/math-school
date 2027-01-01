import { useMemo, useState } from 'react'
import {
  copySet,
  limits,
  type QuestionSet,
  type SavedGame,
} from '../authoring/model'
import { parseSet } from '../authoring/parse'
import { setProblems } from '../authoring/problems'
import type { DraftStore, Repository } from '../authoring/repository'
import type { Template } from '../templates/template'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { EditorHeader } from './EditorHeader'
import { Fits } from './Fits'
import { QuestionsStep } from './QuestionsStep'
import { SharedNotice } from './SharedNotice'
import { TeachShell } from './TeachShell'
import { useEditing } from './useEditing'
import { useFocus } from './useFocus'
import { useTools } from './useTools'

const nothing = () => undefined

/** Набір завдань без гри: спершу завдання, а ігри з ними — потім. */
export function SetEditor({
  saved,
  games,
  templates,
  repository,
  drafts,
}: {
  saved: QuestionSet
  games: SavedGame[]
  templates: Template[]
  repository: Repository
  drafts: DraftStore
}) {
  const focusOn = useFocus(saved.revision ? undefined : 'title')
  const editing = useEditing<QuestionSet>({
    drafts,
    kind: 'set',
    id: saved.id,
    saved,
    parse: parseSet,
    what: 'Набір',
    preview: false,
    onClosePreview: nothing,
    send: async (value, _base, overwrite) => {
      const result = await repository.save({ set: value }, overwrite)
      return result.ok ? { ok: true, value: result.value.set ?? value } : result
    },
    rebase: (now, { revision, createdAt, updatedAt }) => ({
      ...now,
      revision,
      createdAt,
      updatedAt,
    }),
    sendCopy: async (value) => {
      const copy = copySet(value)
      const result = await repository.save({ set: copy })
      return result.ok ? { ok: true, value: `/teach/sets/${copy.id}` } : result
    },
  })
  const { value: set, setValue } = editing
  const [currentId, setCurrentId] = useState(set.questions[0].id)
  const current = set.questions.some(({ id }) => id === currentId)
    ? currentId
    : set.questions[0].id
  const sets = useMemo(() => [set], [set])
  const tools = useTools(sets)
  const problems = useMemo(
    () => (tools ? setProblems(set, tools) : []),
    [set, tools],
  )
  const title = set.title.trim() || 'Новий набір'

  return (
    <TeachShell>
      <title>{`${title} · Math Studio`}</title>
      {editing.dialogs}
      <EditorHeader
        title={title}
        back={{ to: '/teach/sets', text: 'Набори' }}
        updatedAt={set.updatedAt}
        dirty={editing.dirty}
        kept={editing.kept}
        failure={editing.failure}
        onSave={() => void editing.save()}
      />
      <SharedNotice games={games.filter(({ setId }) => setId === set.id)} />
      <div className="mb-5 max-w-xl">
        <Field
          label="Назва набору"
          data-field="title"
          maxLength={limits.title}
          autoComplete="off"
          value={set.title}
          onValue={(title) => setValue((now) => ({ ...now, title }))}
        />
      </div>
      <QuestionsStep
        set={set}
        current={current}
        problems={problems}
        checked={false}
        onChange={(questions) => setValue((now) => ({ ...now, questions }))}
        onCurrent={(id, field) => {
          setCurrentId(id)
          if (field) focusOn(field)
        }}
      >
        <Fits set={set} templates={templates} tools={tools} />
        <Card>
          <p className="mb-4">Коли завдання готові, оберіть для них гру.</p>
          <div className="grid">
            <Button
              variant="outline"
              onClick={() =>
                void editing.saveAndGo(
                  `/teach/games/new?set=${set.id}`,
                  set.revision > 0,
                )
              }
            >
              Створити гру
            </Button>
          </div>
        </Card>
      </QuestionsStep>
    </TeachShell>
  )
}
