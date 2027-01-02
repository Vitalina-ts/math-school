import { useCallback, useMemo, useState } from 'react'
import {
  copyGame,
  copySet,
  limits,
  toGame,
  type GameWithSet,
  type SavedGame,
  onto,
  rebase,
} from '../authoring/model'
import { sameContent } from '../authoring/backup'
import { parseGameWithSet } from '../authoring/parse'
import {
  describe,
  errorsOnly,
  gameProblems,
  templateProblems,
  type Problem,
} from '../authoring/problems'
import type { DraftStore, Repository } from '../authoring/repository'
import type { Game } from '../engine/game'
import { loadTools } from '../math/tools'
import type { Template } from '../templates/template'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Field } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { EditorHeader, ErrorBox } from './EditorHeader'
import { Fits } from './Fits'
import { GamePreview } from './GamePreview'
import { LocalNotice } from './LocalNotice'
import { QuestionsStep } from './QuestionsStep'
import { RulesForm } from './RulesForm'
import { SharedNotice } from './SharedNotice'
import { TeachShell } from './TeachShell'
import { TemplatePicker } from './TemplatePicker'
import { useEditing } from './useEditing'
import { useFocus } from './useFocus'
import { textsOf, useTools } from './useTools'

const steps = ['template', 'questions', 'rules'] as const
type Step = (typeof steps)[number]
const stepNames: Record<Step, string> = {
  template: 'Шаблон',
  questions: 'Завдання',
  rules: 'Правила',
}

const stepOf = (problem: Problem): Step =>
  problem.field || problem.questionId ? 'questions' : 'template'

type Props = {
  saved: GameWithSet
  /** Усі збережені ігри: чи не спільний набір. */
  games: SavedGame[]
  templates: Template[]
  repository: Repository
  drafts: DraftStore
}

export function GameEditor({
  saved,
  games,
  templates,
  repository,
  drafts,
}: Props) {
  const [step, setStep] = useState<Step>('questions')
  const [checked, setChecked] = useState(false)
  const [refused, setRefused] = useState(false)
  const [preview, setPreview] = useState<Game>()
  const focusOn = useFocus(saved.game.revision ? undefined : 'title')
  const closePreview = useCallback(() => {
    setPreview(undefined)
    focusOn('preview')
  }, [focusOn])

  const editing = useEditing<GameWithSet>({
    drafts,
    kind: 'game',
    id: saved.game.id,
    saved,
    parse: parseGameWithSet,
    what: 'Гру або її завдання',
    preview: !!preview,
    onClosePreview: closePreview,
    send: async (value, base, replacing) => {
      const changed =
        replacing ||
        !value.set.revision ||
        value.set.id !== base.set.id ||
        !sameContent(value.set, base.set)
      const result = await repository.save({
        game: value.game,
        ...(changed && { set: value.set }),
      })
      return result.ok
        ? {
            ok: true,
            value: {
              game: result.value.game ?? value.game,
              set: result.value.set ?? value.set,
            },
          }
        : result
    },
    overLatest: async ({ game, set }) => {
      const { games, sets } = await repository.load()
      return {
        game: onto(
          game,
          games.find(({ id }) => id === game.id),
        ),
        set: onto(
          set,
          sets.find(({ id }) => id === set.id),
        ),
      }
    },
    rebase: (now, stored) => ({
      game: rebase(now.game, stored.game),
      set: now.set.id === stored.set.id ? rebase(now.set, stored.set) : now.set,
    }),
    sendCopy: async (value) => {
      const copy = copyGame(value)
      const result = await repository.save(copy)
      return result.ok
        ? { ok: true, value: `/teach/games/${copy.game.id}` }
        : result
    },
  })
  const { value, setValue, dirty } = editing
  const { game, set } = value
  const [currentId, setCurrentId] = useState(set.questions[0].id)
  const current = set.questions.some(({ id }) => id === currentId)
    ? currentId
    : set.questions[0].id
  const template = templates.find(({ id }) => id === game.template)
  const others = games.filter(
    (one) => one.setId === set.id && one.id !== game.id,
  )

  const sets = useMemo(() => [set], [set])
  const tools = useTools(sets)
  const problems = useMemo(
    () => (tools ? gameProblems(value, templates, tools) : []),
    [value, templates, tools],
  )
  const errors = errorsOnly(problems)

  const changeGame = (part: Partial<SavedGame>) =>
    setValue((now) => ({ ...now, game: { ...now.game, ...part } }))
  const goTo = (next: Step) => {
    setStep(next)
    focusOn('step')
  }
  const goToProblem = (problem: Problem) => {
    setChecked(true)
    setStep(stepOf(problem))
    if (problem.questionId) setCurrentId(problem.questionId)
    focusOn(problem.field ?? 'step')
  }

  /** undefined — є помилки, і людину вже підведено до першої. */
  async function ready() {
    const loaded = await loadTools(textsOf([set]))
    const [first] = errorsOnly(gameProblems(value, templates, loaded))
    setRefused(!!first)
    if (!first) return toGame(value, template)
    goToProblem(first)
  }

  const index = steps.indexOf(step)
  const [before, after] = [steps[index - 1], steps[index + 1]]
  const title = game.title.trim() || 'Нова гра'

  const screen = (
    <TeachShell>
      <title>{`${title} · Math Studio`}</title>
      <EditorHeader
        title={title}
        back={{ to: '/teach/games', text: 'Мої ігри' }}
        updatedAt={game.updatedAt}
        dirty={dirty}
        kept={editing.kept}
        failure={editing.failure}
        onSave={() => void editing.save()}
        onPreview={() => void ready().then((one) => one && setPreview(one))}
        notice={
          refused &&
          errors.length > 0 && (
            <ErrorBox>
              Гру ще не можна почати. {describe(errors[0], set)}
            </ErrorBox>
          )
        }
      />
      <nav aria-label="Кроки" className="mb-5">
        <ol className="flex flex-wrap gap-2">
          {steps.map((one, i) => {
            const on = one === step
            const bad = checked && errors.some((error) => stepOf(error) === one)
            return (
              <li key={one}>
                <button
                  type="button"
                  aria-current={on ? 'step' : undefined}
                  onClick={() => goTo(one)}
                  className={`flex min-h-12 min-w-12 cursor-pointer items-center gap-2 rounded-[9px] border-[1.5px] p-1.5 font-semibold ${on ? 'border-link bg-card' : 'border-transparent text-dim'}`}
                >
                  <span
                    className={`grid size-8 place-items-center rounded-[7px] ${bad ? 'bg-bad-soft text-bad' : on ? 'bg-blue text-white' : 'bg-soft text-ink'}`}
                  >
                    {bad ? <Icon name="warn" /> : i + 1}
                  </span>
                  <span className={on ? '' : 'max-sm:sr-only'}>
                    {stepNames[one]}
                  </span>
                  {bad && <span className="sr-only">: є помилки</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <section aria-labelledby="step">
        <h2 id="step" tabIndex={-1} data-field="step" className="sr-only">
          {stepNames[step]}
        </h2>
        {step === 'template' && (
          <>
            <p className="mb-4 text-dim">
              Гру можна змінити будь-коли: завдання лишаться.
            </p>
            <TemplatePicker
              templates={templates}
              value={game.template}
              problems={
                tools &&
                Object.fromEntries(
                  templates.map((one) => [
                    one.id,
                    errorsOnly(templateProblems(set, one, tools))
                      .slice(0, 1)
                      .map((problem) => describe(problem, set))[0],
                  ]),
                )
              }
              onChange={(id) => changeGame({ template: id })}
            />
          </>
        )}
        {step === 'questions' && (
          <>
            <SharedNotice games={others}>
              <Button
                variant="outline"
                onClick={() => {
                  const place = set.questions.findIndex(
                    ({ id }) => id === current,
                  )
                  const copy = copySet(set)
                  setValue({ game: { ...game, setId: copy.id }, set: copy })
                  setCurrentId(copy.questions[place].id)
                  focusOn('step')
                }}
              >
                <Icon name="copy" />
                Зробити окрему копію
              </Button>
            </SharedNotice>
            <div className="mb-5 max-w-xl">
              <Field
                label="Назва гри"
                data-field="title"
                maxLength={limits.title}
                autoComplete="off"
                value={game.title}
                error={
                  checked
                    ? errors.find(({ field }) => field === 'title')?.message
                    : undefined
                }
                onValue={(title) =>
                  // Набір, створений разом із грою, зветься так само.
                  setValue((now) => ({
                    game: { ...now.game, title },
                    set:
                      now.set.title === now.game.title && !others.length
                        ? { ...now.set, title }
                        : now.set,
                  }))
                }
              />
            </div>
            <QuestionsStep
              set={set}
              current={current}
              problems={problems}
              checked={checked}
              onChange={(questions) =>
                setValue((now) => ({ ...now, set: { ...now.set, questions } }))
              }
              onCurrent={(id, field) => {
                setCurrentId(id)
                if (field) focusOn(field)
              }}
            >
              <Fits set={set} templates={templates} tools={tools} />
            </QuestionsStep>
          </>
        )}
        {step === 'rules' && (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <Card>
              <RulesForm
                game={game}
                template={template}
                onChange={changeGame}
              />
            </Card>
            <Card>
              <h3 className="text-lg">Запуск</h3>
              {tools && errors.length > 0 ? (
                <>
                  <p className="mt-2">Щоб запустити гру, виправте:</p>
                  <ul className="mt-2 grid max-h-80 gap-1 overflow-y-auto">
                    {errors.map((problem) => (
                      <li key={describe(problem, set)}>
                        <button
                          type="button"
                          onClick={() => goToProblem(problem)}
                          className="min-h-11 cursor-pointer text-left text-link underline"
                        >
                          {describe(problem, set)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <div className="mt-3 grid gap-4 sm:justify-items-start">
                  {problems
                    .filter(({ questionId }) => !questionId)
                    .map(({ message }) => (
                      <p key={message}>{message}</p>
                    ))}
                  <Button
                    onClick={() =>
                      void ready().then(
                        (one) =>
                          one &&
                          editing.saveAndGo(
                            `/play/my/${game.id}`,
                            game.revision > 0,
                          ),
                      )
                    }
                  >
                    <Icon name="play" filled />
                    {dirty || !game.revision
                      ? 'Зберегти й запустити'
                      : 'Запустити'}
                  </Button>
                </div>
              )}
              <div className="mt-5">
                <LocalNotice />
              </div>
            </Card>
          </div>
        )}
      </section>

      <div className="mt-6 flex justify-between gap-3 border-t border-line pt-4">
        {before ? (
          <Button variant="outline" onClick={() => goTo(before)}>
            <Icon name="back" />
            {stepNames[before]}
          </Button>
        ) : (
          <span />
        )}
        {after && (
          <Button onClick={() => goTo(after)}>
            Далі: {stepNames[after].toLowerCase()}
          </Button>
        )}
      </div>
    </TeachShell>
  )
  return (
    <>
      {/* Захист від втрати не вимикається і між редактором та переглядом. */}
      {editing.dialogs}
      {preview && template ? (
        <GamePreview
          game={preview}
          template={template}
          onClose={closePreview}
        />
      ) : (
        screen
      )}
    </>
  )
}
