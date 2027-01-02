import { knownSettings, limits, type SavedGame } from '../authoring/model'
import type { Settings, Speed } from '../engine/game'
import type { Template } from '../templates/template'
import { Segmented } from '../ui/Segmented'
import { Stepper } from '../ui/Stepper'
import { Switch } from '../ui/Switch'

const speeds: [Speed, string][] = [
  ['calm', 'Спокійна'],
  ['normal', 'Звичайна'],
  ['fast', 'Швидка'],
]

/** Спільні правила й ті, що є лише в обраної гри. */
export function RulesForm({
  game,
  template,
  onChange,
}: {
  game: SavedGame
  template?: Template
  onChange: (part: Partial<SavedGame>) => void
}) {
  const { settings } = game
  const change = (part: Partial<Settings>) =>
    onChange({ settings: { ...settings, ...part } })
  const own = knownSettings(game.templateSettings[game.template], template)
  const changeOwn = (key: string, value: string | boolean) =>
    onChange({
      templateSettings: {
        ...game.templateSettings,
        [game.template]: { ...own, [key]: value },
      },
    })
  return (
    <div className="grid gap-5">
      <Segmented
        label="Швидкість"
        value={settings.speed}
        options={speeds}
        onChange={(speed) => change({ speed })}
      />
      <Stepper
        label="Життя"
        note="Помилка забирає одне життя"
        value={settings.lives}
        min={1}
        max={limits.lives}
        onChange={(lives) => change({ lives })}
      />
      <Switch
        label="Без обмеження життів"
        note="Помилки рахуються, але гру не спиняють. Число життів вище не діє"
        checked={settings.endless === true}
        // Вимкнене правило не записуємо: старі ігри лишаються такими самими.
        onChange={(on) => change({ endless: on ? true : undefined })}
      />
      {template?.picks?.map(({ key, label, note, options }) => (
        <div key={key}>
          <Segmented
            label={label}
            value={String(own[key])}
            options={options.map(({ value, label }) => [value, label])}
            onChange={(value) => changeOwn(key, value)}
          />
          <p className="mt-1.5 text-sm text-dim">
            {note}. Лише у грі «{template.name}»
          </p>
        </div>
      ))}
      <div>
        <Switch
          label="Підказки"
          note="Учень відкриває сам"
          checked={settings.hints}
          onChange={(hints) => change({ hints })}
        />
        <Switch
          label="Пояснення після помилки"
          note="Правильну відповідь видно завжди"
          checked={settings.explanations}
          onChange={(explanations) => change({ explanations })}
        />
        {template?.switches?.map(({ key, label, note }) => (
          <Switch
            key={key}
            label={label}
            note={`${note}. Лише у грі «${template.name}»`}
            checked={own[key] === true}
            onChange={(on) => changeOwn(key, on)}
          />
        ))}
        <Switch
          label="Без руху"
          note={`${template?.stillNote ?? 'Усе стоїть на місці'}. Учень теж може змінити`}
          checked={settings.still}
          onChange={(still) => change({ still })}
        />
      </div>
    </div>
  )
}
