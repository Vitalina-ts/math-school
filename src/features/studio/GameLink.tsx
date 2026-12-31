import { useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { FormMessage } from '../auth/FormMessage'
import { homeworkLink } from '../homework/homeworkStyles'
import { closeLink, openLink, type SavedGame } from './games'

/** Вікно викладача: увімкнути, скопіювати або вимкнути посилання для учнів. */
export function GameLink({
  game,
  onChange,
  onClose,
}: {
  game: SavedGame
  onChange: (code: string | null) => void
  onClose: () => void
}) {
  const [closing, setClosing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const url = `${location.origin}/play/${game.linkCode}`

  async function turnOn() {
    setBusy(true)
    setError(undefined)
    const { code, error } = await openLink(game.id)
    setBusy(false)
    if (code) onChange(code)
    else setError(error)
  }

  async function turnOff() {
    setBusy(true)
    setError(undefined)
    const failed = await closeLink(game.id)
    setBusy(false)
    if (failed) return setError(failed)
    setClosing(false)
    setCopied(false)
    onChange(null)
    toast('Посилання вимкнено.')
  }

  async function copy() {
    setError(undefined)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // Браузер не дав доступу до буфера: лишається скопіювати вручну.
      setCopied(false)
      field.current?.select()
      setError('Не вдалося скопіювати. Скопіюйте виділену адресу самі.')
    }
  }

  return (
    <Modal
      open
      title={closing ? 'Вимкнути посилання?' : 'Посилання для учнів'}
      onClose={() => {
        if (!busy) onClose()
      }}
      actions={
        closing ? (
          <>
            <Button variant="danger" loading={busy} onClick={turnOff}>
              Вимкнути
            </Button>
            <Button
              autoFocus
              variant="outline"
              disabled={busy}
              onClick={() => {
                setError(undefined)
                setClosing(false)
              }}
            >
              Скасувати
            </Button>
          </>
        ) : game.linkCode ? (
          <>
            <Button autoFocus onClick={copy}>
              Скопіювати
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className={homeworkLink}
            >
              Відкрити
            </a>
            <Button
              variant="danger"
              onClick={() => {
                setError(undefined)
                setClosing(true)
              }}
            >
              Вимкнути
            </Button>
          </>
        ) : (
          <Button autoFocus loading={busy} onClick={turnOn}>
            Увімкнути посилання
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        <p className="font-bold wrap-anywhere">{game.title}</p>
        {closing ? (
          <p>
            Учні більше не відкриють гру за цією адресою. Потім можна ввімкнути
            нове посилання, але воно буде іншим.
          </p>
        ) : (
          <>
            {game.linkCode && (
              <TextField
                ref={field}
                label="Адреса гри"
                readOnly
                value={url}
                onFocus={(event) => event.target.select()}
              />
            )}
            <p>
              Гру відкриє кожен, хто має посилання, без входу. Імені не просимо,
              результат не зберігаємо. Якщо ви зміните гру, учні побачать нові
              завдання за тим самим посиланням.
            </p>
          </>
        )}
        {/* Спливне повідомлення сховалося б під затемненням вікна. */}
        <p role="status" className="text-label font-medium empty:hidden">
          {copied && !closing && 'Посилання скопійовано.'}
        </p>
        <FormMessage error={error} />
      </div>
    </Modal>
  )
}
