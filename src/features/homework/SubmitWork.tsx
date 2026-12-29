import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import {
  homeworkFilePath,
  removeHomeworkFiles,
  uploadWithProgress,
} from '../../lib/homeworkFiles'
import { prepareWorkFile } from '../../lib/photos'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { FormMessage } from '../auth/FormMessage'
import type { HomeworkFile } from './homework'
import { submitWork } from './studentHomework'

const maxFiles = 10
const pickerClass =
  'flex min-h-12 cursor-pointer items-center justify-center rounded-10 border-2 border-dashed border-blue bg-white p-4 text-center text-label font-bold text-blue hover:bg-tab has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue has-disabled:cursor-not-allowed has-disabled:opacity-50'

type Item = {
  id: string
  file: File
  /** Адреса файлу в памʼяті сторінки, для перегляду. */
  preview: string
  state: 'ready' | 'uploading' | 'done' | 'error'
  progress: number
  /** Шлях у сховищі, коли файл уже завантажено. */
  path?: string
  error?: string
}

type Props = { workId: string; again: boolean; onSent: () => void }

export function SubmitWork({ workId, again, onSent }: Props) {
  const [items, setItems] = useState<Item[]>([])
  const [comment, setComment] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [sending, setSending] = useState(false)
  // Відповідь загубилася: повторити можна лише те саме, без змін.
  const [unsure, setUnsure] = useState(false)
  const [pickError, setPickError] = useState<string[]>([])
  const [error, setError] = useState<string>()
  // Одразу, не чекаючи перемальовування: від подвійного натискання.
  const busy = useRef(false)
  const alive = useRef(false)
  const previews = useRef(new Set<string>())
  // Той самий номер спроби для всіх повторів: база не створить другої.
  const [attemptId] = useState(() => crypto.randomUUID())
  const blocker = useUnsavedChanges(items.length > 0 || comment.trim() !== '')

  useEffect(() => {
    const urls = previews.current
    alive.current = true
    return () => {
      alive.current = false
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const patch = (id: string, change: Partial<Item>) =>
    setItems((list) =>
      list.map((item) => (item.id === id ? { ...item, ...change } : item)),
    )

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? [])
    // Щоб той самий файл можна було вибрати ще раз після видалення.
    event.currentTarget.value = ''
    if (!picked.length || busy.current) return

    const problems: string[] = []
    const free = maxFiles - items.length
    if (picked.length > free)
      problems.push(`Можна додати до ${maxFiles} файлів. Зайві не додано.`)
    setPickError([])
    setError(undefined)
    setPreparing(true)
    // По одному: кілька великих фото разом не вміщаються в памʼять телефона.
    for (const source of picked.slice(0, free)) {
      try {
        const file = await prepareWorkFile(source)
        if (!alive.current) return
        const preview = URL.createObjectURL(file)
        previews.current.add(preview)
        setItems((list) => [
          ...list,
          {
            id: crypto.randomUUID(),
            file,
            preview,
            state: 'ready',
            progress: 0,
          },
        ])
      } catch (error) {
        problems.push(`${source.name}: ${(error as Error).message}`)
      }
    }
    if (!alive.current) return
    setPreparing(false)
    setPickError(problems)
  }

  function remove(item: Item) {
    setItems((list) => list.filter(({ id }) => id !== item.id))
    URL.revokeObjectURL(item.preview)
    previews.current.delete(item.preview)
    setPickError([])
    // Не вдалося — файл згодом прибере список завдань.
    if (item.path) void removeHomeworkFiles([item.path])
  }

  function move(index: number, step: -1 | 1, button: HTMLButtonElement) {
    setItems((list) => {
      const next = [...list]
      ;[next[index], next[index + step]] = [next[index + step], next[index]]
      return next
    })
    // Переставлена картка губить фокус: повертаємо його на ту саму кнопку.
    // На краю вона вимкнена, тоді — на сусідню.
    requestAnimationFrame(() => {
      const other = button.nextElementSibling ?? button.previousElementSibling
      const target = button.disabled ? other : button
      if (target instanceof HTMLElement) target.focus()
    })
  }

  async function upload(item: Item) {
    patch(item.id, { state: 'uploading', progress: 0, error: undefined })
    const path = homeworkFilePath('submissions', workId)
    try {
      await uploadWithProgress(path, item.file, (progress) =>
        patch(item.id, { progress }),
      )
      patch(item.id, { state: 'done', path })
      return path
    } catch (error) {
      patch(item.id, { state: 'error', error: (error as Error).message })
      return null
    }
  }

  /** Не дає двом діям іти одночасно. */
  async function once(action: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setSending(true)
    setError(undefined)
    try {
      await action()
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  async function send() {
    if (!items.length) return setError('Додай хоча б одне фото або PDF.')

    const files: HomeworkFile[] = []
    for (const item of items) {
      const path = item.path ?? (await upload(item))
      // Учень пішов зі сторінки: недороблену роботу не надсилаємо.
      if (!alive.current) return
      if (path) files.push({ path, file_name: item.file.name })
    }
    if (files.length < items.length) {
      return setError(
        'Не всі файли завантажилися, тому роботу ще не надіслано. Вибрані файли збережено на цій сторінці.',
      )
    }

    const answer = await submitWork(workId, attemptId, comment, files)
    if (!alive.current) return
    setUnsure(answer.state === 'unknown')
    if (answer.state === 'sent') return onSent()
    if (answer.state === 'refused') return setError(answer.message)
    if (answer.state === 'filesGone') {
      setItems((list) =>
        list.map((item) => ({ ...item, state: 'ready', path: undefined })),
      )
      return setError(
        'Файли треба завантажити ще раз. Натисни «Надіслати викладачу».',
      )
    }
    setError(
      'Звʼязок зник, і ми не знаємо, чи надіслано роботу. Спробуй ще раз: двічі вона не надішлеться.',
    )
  }

  const locked = sending || unsure
  const pickLocked = locked || preparing || items.length >= maxFiles
  const failed = unsure || items.some(({ state }) => state === 'error')

  return (
    <section
      aria-labelledby="my-work"
      className="min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-6"
    >
      <h2 id="my-work" className="text-h3">
        {again ? 'Надіслати ще раз' : 'Моя робота'}
      </h2>
      <p className="mt-2 text-label text-dim">
        До 10 файлів: фото або PDF до 10 МБ. Не закривай і не оновлюй сторінку,
        доки не надішлеш: вибрані файли є лише тут.
      </p>

      {items.length > 0 && (
        <ol className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {items.map((item, index) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-2">
              <a
                href={item.preview}
                target="_blank"
                rel="noopener"
                className="grid h-40 place-items-center overflow-hidden rounded-10 bg-photo"
              >
                {item.file.type === 'application/pdf' ? (
                  <span className="font-heading text-h3">PDF</span>
                ) : (
                  <img
                    src={item.preview}
                    alt=""
                    className="h-40 w-full object-contain"
                  />
                )}
                <span className="sr-only">
                  Відкрити файл {index + 1} у новій вкладці
                </span>
              </a>
              <p className="text-label wrap-anywhere">
                {index + 1}. {item.file.name}
              </p>
              {item.state === 'uploading' && (
                <div>
                  <progress
                    max={100}
                    value={item.progress}
                    aria-label={`Завантаження файлу ${index + 1}`}
                    className="h-2 w-full accent-blue"
                  />
                  <p className="text-label text-dim">{item.progress}%</p>
                </div>
              )}
              {item.state === 'done' && (
                <p className="text-label font-medium">Завантажено</p>
              )}
              {item.state === 'error' && (
                <>
                  <p className="text-label font-medium text-redt">
                    {item.error}
                  </p>
                  <Button
                    variant="outline"
                    disabled={locked}
                    aria-label={`Спробувати ще раз завантажити файл ${index + 1}`}
                    onClick={() =>
                      void once(async () => {
                        await upload(item)
                      })
                    }
                  >
                    Спробувати ще раз
                  </Button>
                </>
              )}
              {items.length > 1 && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="soft"
                    disabled={locked || index === 0}
                    aria-label={`Пересунути файл ${index + 1} раніше`}
                    onClick={(event) => move(index, -1, event.currentTarget)}
                  >
                    ←
                  </Button>
                  <Button
                    variant="soft"
                    disabled={locked || index === items.length - 1}
                    aria-label={`Пересунути файл ${index + 1} далі`}
                    onClick={(event) => move(index, 1, event.currentTarget)}
                  >
                    →
                  </Button>
                </div>
              )}
              <Button
                variant="outline"
                disabled={locked}
                aria-label={`Видалити файл ${index + 1}`}
                onClick={() => remove(item)}
              >
                Видалити
              </Button>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-4 grid gap-3">
        <label className={pickerClass}>
          Додати фото або PDF
          <input
            type="file"
            multiple
            accept="image/*,application/pdf"
            disabled={pickLocked}
            onChange={(event) => void pick(event)}
            className="sr-only"
          />
        </label>
        {/* Лише там, де екран сенсорний: на компʼютері камера не відкриється. */}
        <label className={`hidden pointer-coarse:flex ${pickerClass}`}>
          Сфотографувати
          <input
            type="file"
            accept="image/*"
            capture="environment"
            disabled={pickLocked}
            onChange={(event) => void pick(event)}
            className="sr-only"
          />
        </label>
        <p role="status" className="text-label text-dim empty:hidden">
          {preparing ? 'Готуємо файли…' : ''}
        </p>
        <ul
          role="alert"
          className="grid gap-1 text-label font-medium wrap-anywhere text-redt empty:hidden"
        >
          {pickError.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <TextArea
          label="Коментар, за бажанням"
          value={comment}
          disabled={locked}
          onChange={(event) => setComment(event.currentTarget.value)}
        />
        <FormMessage error={error} />
        <Button
          loading={sending}
          disabled={preparing}
          onClick={() => void once(send)}
        >
          {failed ? 'Спробувати ще раз' : 'Надіслати викладачу'}
        </Button>
      </div>

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Роботу не надіслано"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Вийти без надсилання
            </Button>
          </>
        }
      >
        <p>Якщо вийти зараз, вибрані файли й коментар зникнуть.</p>
      </Modal>
    </section>
  )
}
