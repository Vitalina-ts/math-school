import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { Checkbox, Select, TextField } from '../../../components/ui/Field'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../components/ui/Toast'
import { useUnsavedChanges } from '../../../lib/unsavedChanges'
import { FormMessage } from '../../auth/FormMessage'
import type { Game, Settings, Speed } from '../core/game'
import { GamePreview } from '../GamePreview'
import { saveGame } from '../games'
import {
  draftErrors,
  isValid,
  maxQuestions,
  move,
  newQuestion,
  toGame,
  toStored,
  type Draft,
  type DraftQuestion,
} from './draft'
import { QuestionFields } from './QuestionFields'
import { SymbolBar, type MathInput } from './SymbolBar'

const cardClass = 'min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-6'

export function GameForm({ id, initial }: { id?: string; initial: Draft }) {
  // Номер нової гри: повторне збереження після обриву не створить другої.
  const [gameId] = useState(() => id ?? crypto.randomUUID())
  const [start] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [checked, setChecked] = useState(false)
  const [added, setAdded] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [preview, setPreview] = useState<Game>()
  const [saved, setSaved] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const fieldRef = useRef<MathInput>(null)
  const navigate = useNavigate()
  const toast = useToast()

  const dirty = !saved && JSON.stringify(start) !== JSON.stringify(draft)
  const blocker = useUnsavedChanges(dirty)
  // Перехід після збереження: лише тоді, коли незбереженого вже немає.
  useEffect(() => {
    if (saved) void navigate('/teacher/games')
  }, [saved, navigate])

  // Помилки показуємо після першої спроби зберегти, далі — одразу.
  const errors = checked ? draftErrors(draft) : undefined
  const { questions, settings } = draft

  const setQuestions = (next: DraftQuestion[]) =>
    setDraft({ ...draft, questions: next })
  const setSettings = (change: Partial<Settings>) =>
    setDraft({ ...draft, settings: { ...settings, ...change } })

  function insertAfter(index: number, question: DraftQuestion) {
    setQuestions([
      ...questions.slice(0, index + 1),
      question,
      ...questions.slice(index + 1),
    ])
    setAdded(question.id)
  }

  function check() {
    setError(undefined)
    if (isValid(draftErrors(draft))) return true
    setChecked(true)
    // Поля отримають позначку після перемальовування.
    requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus(),
    )
    return false
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !check()) return
    setBusy(true)
    const failed = await saveGame(gameId, draft)
    setBusy(false)
    if (failed) return setError(failed)
    toast('Гру збережено.')
    setSaved(true)
  }

  return (
    <>
      <form
        ref={formRef}
        noValidate
        onSubmit={submit}
        onFocus={(event) => {
          const field = event.target as Element
          if (field.matches('[data-math]')) {
            fieldRef.current = field as MathInput
          }
        }}
        // Enter у полі не має зберігати недописану гру.
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.target instanceof HTMLInputElement)
            event.preventDefault()
        }}
        className="grid min-w-0 gap-5"
      >
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[1fr_20rem]">
          <section aria-labelledby="questions" className={cardClass}>
            <h2 id="questions" className="mb-4 text-h3">
              1. Впишіть завдання
            </h2>
            <TextField
              label="Назва гри"
              maxLength={100}
              value={draft.title}
              error={errors?.title}
              onChange={(event) =>
                setDraft({ ...draft, title: event.target.value })
              }
            />
            <p className="my-4 text-small text-dim">
              Дріб — {'{1/2}'}, степінь — x^2, корінь — √(x+1). Кнопки внизу
              вставляють їх за вас.
            </p>
            <div className="grid gap-6">
              {questions.map((question, i) => (
                <QuestionFields
                  key={question.id}
                  question={question}
                  number={i + 1}
                  total={questions.length}
                  errors={errors?.questions[question.id]}
                  focused={question.id === added}
                  canAdd={questions.length < maxQuestions}
                  onChange={(change) =>
                    setQuestions(
                      questions.map((old) =>
                        old.id === question.id ? { ...old, ...change } : old,
                      ),
                    )
                  }
                  onMove={(by) => setQuestions(move(questions, i, by))}
                  onCopy={() =>
                    insertAfter(i, { ...question, id: crypto.randomUUID() })
                  }
                  onRemove={() =>
                    setQuestions(
                      questions.filter(({ id }) => id !== question.id),
                    )
                  }
                />
              ))}
            </div>
            <div className="mt-6">
              <Button
                variant="outline"
                disabled={questions.length >= maxQuestions}
                onClick={() => insertAfter(questions.length - 1, newQuestion())}
              >
                Додати завдання
              </Button>
              <p className="mt-2 text-small text-dim">
                Завдань: {questions.length} з {maxQuestions}
              </p>
            </div>
          </section>

          <section aria-labelledby="rules" className={cardClass}>
            <h2 id="rules" className="mb-4 text-h3">
              2. Правила
            </h2>
            <div className="grid gap-4">
              <Select
                label="Швидкість"
                value={settings.speed}
                onChange={(event) =>
                  setSettings({ speed: event.target.value as Speed })
                }
              >
                <option value="calm">Спокійна</option>
                <option value="normal">Звичайна</option>
                <option value="fast">Швидка</option>
              </Select>
              <Select
                label="Життя"
                value={settings.lives}
                onChange={(event) =>
                  setSettings({ lives: Number(event.target.value) })
                }
              >
                {Array.from({ length: 9 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </Select>
              <Checkbox
                label="Показувати підказки"
                checked={settings.hints}
                onChange={(event) =>
                  setSettings({ hints: event.target.checked })
                }
              />
              <Checkbox
                label="Пояснювати помилки"
                checked={settings.explanations}
                onChange={(event) =>
                  setSettings({ explanations: event.target.checked })
                }
              />
            </div>
          </section>
        </div>

        {/* Під рукою, хоч би скільки завдань було. На телефоні боком — у кінці. */}
        <div className="sticky bottom-0 z-10 -mx-4 grid gap-3 border-t-2 border-line bg-paper px-4 py-3 md:-mx-8 md:px-8 short:static">
          <SymbolBar getField={() => fieldRef.current} />
          <FormMessage
            error={
              errors && !isValid(errors)
                ? 'Заповніть поля, позначені червоним.'
                : error
            }
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy}>
              Зберегти
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (!check()) return
                setPreview(
                  toGame(draft.title.trim(), settings, toStored(draft)),
                )
              }}
            >
              Переглянути
            </Button>
          </div>
        </div>
      </form>

      {preview && (
        <GamePreview game={preview} onClose={() => setPreview(undefined)} />
      )}
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Зміни не збережено"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Не зберігати
            </Button>
          </>
        }
      >
        <p>Якщо перейти зараз, зміни в грі зникнуть.</p>
      </Modal>
    </>
  )
}
