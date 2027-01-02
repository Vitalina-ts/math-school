import { useRef, useState } from 'react'
import {
  compareBackup,
  leftOut,
  maxBackupSize,
  planImport,
  readBackup,
  replacedNames,
  writeBackup,
  type Backup,
  type Choice,
  type ImportPlan,
  type Skipped,
} from '../authoring/backup'
import type { Library, Repository } from '../authoring/repository'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { useOnce } from '../ui/useOnce'
import { ErrorBox } from './EditorHeader'
import { saveMessages } from './Guards'

const choices: [Choice, string, string][] = [
  ['both', 'Лишити обидва', 'Версії з файлу зʼявляться поруч як копії'],
  ['mine', 'Лишити мої', 'Додати лише те, чого тут немає'],
  ['file', 'Замінити моїми з файлу', 'Ваші версії зникнуть'],
]

function SkippedList({ items }: { items: Skipped[] }) {
  return (
    <ul className="mt-1 max-h-44 list-disc overflow-y-auto pl-5 text-ink wrap-anywhere">
      {items.map(({ name, reason }, i) => (
        <li key={i}>
          {name}: {reason}
        </li>
      ))}
    </ul>
  )
}

function download(library: Library) {
  const at = new Date()
  const url = URL.createObjectURL(
    new Blob([writeBackup(library, at.toISOString())], {
      type: 'application/json',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `math-studio-${at.toISOString().slice(0, 10)}.json`
  link.click()
  // Браузер має встигнути почати завантаження.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Копія всіх ігор у файл і відновлення з нього. */
export function BackupPanel({
  library,
  unsaved,
  repository,
  onRestored,
}: {
  library: Library
  /** Є незбережені чернетки: у файл вони не потраплять. */
  unsaved: boolean
  repository: Repository
  onRestored: (message: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [failure, setFailure] = useState('')
  const [refused, setRefused] = useState<Skipped[]>([])
  const [found, setFound] = useState<{ backup: Backup; skipped: Skipped[] }>()
  const [choice, setChoice] = useState<Choice>('both')
  const { busy, once } = useOnce()
  /** Те, на що людина погоджується: далі не міняється. */
  const [confirmed, setConfirmed] = useState<{
    plan: ImportPlan
    labels: string[]
  }>()
  const sure = confirmed !== undefined
  const empty = !library.games.length && !library.sets.length

  const close = () => {
    setFound(undefined)
    setConfirmed(undefined)
    setChoice('both')
    input.current?.focus()
  }

  async function read(file?: File) {
    if (!file) return
    setFailure('')
    setRefused([])
    if (file.size > maxBackupSize)
      return setFailure('Файл завеликий: можна до 10 МБ.')
    const text = await file.text().catch(() => undefined)
    if (text === undefined) return setFailure('Файл не вдалося прочитати.')
    const result = readBackup(text, library.sets)
    if (result.ok) setFound(result)
    else {
      setFailure(result.message)
      setRefused(result.skipped ?? [])
    }
  }

  const plan =
    confirmed?.plan ?? (found && planImport(library, found.backup, choice))
  async function restore() {
    if (!plan) return
    const result = await repository.importAll(plan)
    close()
    if (result.ok)
      onRestored(
        `Відновлено: ігор ${plan.games.length}, наборів ${plan.sets.length}.`,
      )
    else
      setFailure(
        result.problem === 'full'
          ? 'Не вистачило місця в браузері. Нічого не змінено.'
          : result.problem === 'conflict'
            ? library.broken.length
              ? 'Ваші ігри щойно змінилися, або заважає зламаний запис зі списку вгорі. Нічого не змінено. Приберіть його й оберіть файл ще раз.'
              : 'Ігри щойно змінили в іншій вкладці. Нічого не змінено, оберіть файл ще раз.'
            : saveMessages[result.problem],
      )
  }

  const left = found ? leftOut(library, found.backup, choice) : []
  const compared = found && compareBackup(library, found.backup)
  const all = compared && [
    { name: 'Ігри', ...compared.games },
    { name: 'Набори', ...compared.sets },
  ]
  const different = compared
    ? [...compared.sets.different, ...compared.games.different]
    : []
  const replaced = plan ? replacedNames(library, plan) : []
  const nothing = !plan?.games.length && !plan?.sets.length

  return (
    <section aria-labelledby="backup" className="mt-10">
      <Card>
        <h2 id="backup" className="text-lg">
          Резервна копія
        </h2>
        <p className="mt-2 max-w-[65ch] text-dim">
          Файл з усіма іграми й наборами. Збережіть його в надійному місці або
          перенесіть ігри в інший браузер.
        </p>
        {unsaved && (
          <p className="mt-2">
            Є незбережені зміни. У файлі їх не буде, доки не збережете.
          </p>
        )}
        <div className="mt-4 grid gap-2.5 sm:flex">
          {!empty && (
            <Button variant="outline" onClick={() => download(library)}>
              <Icon name="download" />
              Завантажити копію
            </Button>
          )}
          <label className="relative inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-[9px] border-[1.5px] border-border bg-card px-4 py-2 text-[0.9375rem] font-semibold outline-offset-3 outline-link has-focus-visible:outline-3">
            <input
              ref={input}
              type="file"
              accept=".json,application/json"
              className="sr-only top-1/2 left-1/2"
              onChange={({ target }) => {
                const file = target.files?.[0]
                void read(file)
                // Той самий файл можна обрати ще раз.
                target.value = ''
              }}
            />
            <Icon name="upload" />
            Відновити з файлу
          </label>
        </div>
        <div role="alert" className="mt-4 empty:hidden">
          {failure && (
            <ErrorBox>
              {failure}
              {refused.length > 0 && <SkippedList items={refused} />}
            </ErrorBox>
          )}
        </div>
      </Card>
      <Modal
        open={!!found}
        onClose={() => {
          if (!busy) close()
        }}
        title={sure ? 'Замінити ваші версії?' : 'Відновлення з файлу'}
        actions={
          nothing ? (
            <Button onClick={close}>Зрозуміло</Button>
          ) : (
            <>
              <Button
                variant={sure ? 'danger' : 'primary'}
                aria-disabled={busy}
                onClick={() =>
                  replaced.length && !sure
                    ? setConfirmed({ plan: plan!, labels: replaced })
                    : void once(restore)
                }
              >
                {busy ? 'Зачекайте…' : sure ? 'Замінити' : 'Відновити'}
              </Button>
              <Button
                variant="outline"
                aria-disabled={busy}
                onClick={() => {
                  if (!busy) close()
                }}
              >
                Скасувати
              </Button>
            </>
          )
        }
      >
        {sure ? (
          <>
            <p>Повернути їх не вийде. Буде замінено:</p>
            <ul className="mt-2 max-h-52 list-disc overflow-y-auto pl-5 wrap-anywhere">
              {confirmed.labels.map((label, i) => (
                <li key={i}>{label}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <ul className="grid gap-1">
              {all?.map(({ name, fresh, same, different }) => (
                <li key={name}>
                  <b>{name}:</b> нових {fresh.length}, таких самих {same.length}
                  , інших {different.length}
                </li>
              ))}
            </ul>
            {!!found?.skipped.length && (
              <div className="mt-3 text-bad">
                <p className="font-semibold">
                  Буде пропущено, бо запис зіпсовано або неповний:{' '}
                  {found.skipped.length}
                </p>
                <SkippedList items={found.skipped} />
              </div>
            )}
            {different.length > 0 && (
              <fieldset className="mt-4">
                <legend className="font-semibold">
                  Що робити з тими, що відрізняються?
                </legend>
                {choices.map(([value, label, note]) => (
                  <label
                    key={value}
                    className="flex min-h-12 cursor-pointer items-start gap-3 py-2"
                  >
                    <input
                      type="radio"
                      name="choice"
                      checked={choice === value}
                      onChange={() => setChoice(value)}
                      className="mt-1 size-5 shrink-0 accent-blue"
                    />
                    <span>
                      {label}
                      <span className="block text-sm text-dim">{note}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
            {left.length > 0 && (
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                  Не буде додано, бо вже є тут: {left.length}
                </summary>
                <SkippedList items={left} />
              </details>
            )}
            <p className="mt-3">
              {nothing
                ? 'Записувати нічого.'
                : 'Решта ваших ігор лишиться без змін.'}
            </p>
          </>
        )}
      </Modal>
    </section>
  )
}
