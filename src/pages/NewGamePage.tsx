import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { newId } from '../authoring/model'
import type { Repository } from '../authoring/repository'
import { TeachShell } from '../editor/TeachShell'
import { TemplatePicker } from '../editor/TemplatePicker'
import { useLibrary } from '../editor/useLibrary'
import { plural } from '../play/plural'
import { templates } from '../templates/registry'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { LibraryState } from './LibraryState'
import { questionsWord } from './words'

/** Вибір шаблону й завдань. Сама гра починається вже в редакторі. */
export function NewGamePage({ repository }: { repository: Repository }) {
  const { library, reload } = useLibrary(repository)
  const [params] = useSearchParams()
  const [template, setTemplate] = useState(templates[0].id)
  const [chosen, setChosen] = useState(params.get('set') ?? '')
  const navigate = useNavigate()
  const sets = typeof library === 'object' ? library.sets : []
  const set = sets.find(({ id }) => id === chosen)

  return (
    <TeachShell>
      <title>Нова гра · Math Studio</title>
      <Link
        to="/teach/games"
        className="mb-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-link"
      >
        <Icon name="back" />
        Мої ігри
      </Link>
      <h1 className="text-[1.625rem] sm:text-3xl">Нова гра</h1>
      {typeof library === 'string' ? (
        <div className="mt-5">
          <LibraryState state={library} onRetry={() => void reload()} />
        </div>
      ) : (
        <form
          className="mt-5 grid gap-8"
          onSubmit={(event) => {
            event.preventDefault()
            const query = new URLSearchParams({ template })
            if (set) query.set('set', set.id)
            void navigate(`/teach/games/${newId()}?${query}`)
          }}
        >
          <section aria-labelledby="template">
            <h2 id="template" className="mb-3 text-lg">
              Оберіть шаблон
            </h2>
            <TemplatePicker
              templates={templates}
              value={template}
              onChange={setTemplate}
            />
          </section>
          {sets.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-3 font-heading text-lg font-bold">
                Які завдання взяти?
              </legend>
              <div className="grid max-h-96 max-w-2xl gap-2 overflow-y-auto p-1">
                {[undefined, ...sets].map((one) => (
                  <label
                    key={one?.id ?? 'new'}
                    className="flex min-h-13 cursor-pointer items-center gap-3 rounded-[9px] border-[1.5px] border-line bg-card px-4 py-2 has-checked:border-link has-checked:bg-soft"
                  >
                    <input
                      type="radio"
                      name="set"
                      checked={one ? one === set : !set}
                      onChange={() => setChosen(one?.id ?? '')}
                      className="size-5 shrink-0 accent-blue"
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <span className="font-semibold">
                        {one ? one.title || 'Без назви' : 'Нові завдання'}
                      </span>
                      <span className="block text-sm text-dim">
                        {one
                          ? `${one.questions.length} ${plural(one.questions.length, questionsWord)}`
                          : 'Введу свої приклади'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid border-t border-line pt-4 sm:justify-items-end">
            <Button type="submit">Далі: завдання</Button>
          </div>
        </form>
      )}
    </TeachShell>
  )
}
