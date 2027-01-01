import type { Game, TemplateSettings } from '../engine/game'
import type { Template } from '../templates/template'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { PageShell } from '../ui/PageShell'
import { Switch } from '../ui/Switch'
import { FocusHeading } from './FocusHeading'

type StartScreenProps = {
  game: Game
  template: Template
  /** Учень повернувся з гри, а не щойно відкрив сторінку. */
  returned: boolean
  still: boolean
  systemStill: boolean
  settings: TemplateSettings
  onStillChange: (still: boolean) => void
  onStart: () => void
}

export function StartScreen({
  game,
  template,
  returned,
  still,
  systemStill,
  settings,
  onStillChange,
  onStart,
}: StartScreenProps) {
  const { Cover } = template
  // Правила задав викладач: учень їх лише читає.
  const rules = template.switches?.filter(({ key }) => settings[key] === true)
  return (
    <PageShell narrow>
      <title>{`${game.title} · Math Studio`}</title>
      <Card>
        <div className="grid gap-5 sm:grid-cols-2 sm:items-center">
          <Cover />
          <div>
            <p className="text-dim">{template.name}</p>
            <FocusHeading focus={returned} className="text-2xl">
              {game.title}
            </FocusHeading>
            <p className="mt-2">{template.rule}.</p>
          </div>
        </div>
        <ul className="mt-5 list-disc space-y-1 pl-5">
          <li>Завдань: {game.questions.length}</li>
          <li>Життів: {game.settings.lives}. Помилка забирає одне</li>
          {template.picks?.map(({ key, label, options, initial }) => (
            <li key={key}>
              {label}:{' '}
              {options
                .find(({ value }) => value === (settings[key] ?? initial))
                ?.label.toLowerCase()}
            </li>
          ))}
          {rules?.map(({ key, label, note }) => (
            <li key={key}>
              {label}: {note[0].toLowerCase() + note.slice(1)}
            </li>
          ))}
          {!rules?.some(({ timed }) => timed) && (
            <li>Поспішати не треба: час на відповідь не обмежено</li>
          )}
          <li>
            На компʼютері: {template.keys ?? 'клавіші 1–4 — відповідь'}, Esc —
            пауза
          </li>
        </ul>
        <div className="mt-5 grid">
          <Switch
            label="Без руху"
            note={
              systemStill
                ? 'Увімкнено, бо анімацію вимкнено у вашому пристрої'
                : template.stillNote
            }
            checked={still || systemStill}
            disabled={systemStill}
            onChange={onStillChange}
          />
        </div>
        <div className="mt-5 grid sm:inline-grid">
          <Button onClick={onStart}>
            <Icon name="play" filled />
            Почати гру
          </Button>
        </div>
      </Card>
    </PageShell>
  )
}
