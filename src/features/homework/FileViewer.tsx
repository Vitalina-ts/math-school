import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { homeworkViewUrl, viewSeconds } from '../../lib/homeworkFiles'
import type { HomeworkFile } from './homework'
import { homeworkLink } from './homeworkStyles'

const zooms = [1, 1.5, 2, 3, 4]

/**
 * Тимчасове посилання на файл. keepFresh оновлює його до того, як воно
 * застаріє: потрібно для посилань, на які ще натиснуть.
 */
function useFileUrl(path: string, keepFresh: boolean) {
  const [state, setState] = useState<{ url?: string; failed?: boolean }>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const load = () =>
      homeworkViewUrl(path).then(
        (url) => {
          if (active) setState({ url })
        },
        () => {
          if (active) setState({ failed: true })
        },
      )
    void load()
    if (!keepFresh) {
      return () => {
        active = false
      }
    }
    const timer = window.setInterval(() => void load(), viewSeconds * 800)
    // Таймер сплячої вкладки зупиняється, тому оновлюємо й після повернення.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [path, keepFresh, attempt])

  return { ...state, attempt, renew: () => setAttempt((count) => count + 1) }
}

type PhotoProps = {
  file: HomeworkFile
  label: string
  /** Поворот у чвертях оберту. */
  turn: number
  zoom: number
}

function Photo({ file, label, turn, zoom }: PhotoProps) {
  // Не фото або пошкоджений файл: лишається відкрити його в новій вкладці.
  const [broken, setBroken] = useState(false)
  const isPdf = /\.pdf$/i.test(file.file_name)
  const { url, failed, attempt, renew } = useFileUrl(file.path, isPdf || broken)
  const retried = useRef(false)

  if (failed) {
    return (
      <div role="alert" className="grid justify-items-center gap-3 p-4">
        <p>Не вдалося відкрити файл. Перевірте інтернет.</p>
        <Button variant="outline" onClick={renew}>
          Спробувати ще раз
        </Button>
      </div>
    )
  }
  if (!url) return <p role="status">Відкриваємо файл…</p>
  if (isPdf || broken) {
    return (
      <div className="grid justify-items-center gap-3 p-4 text-center">
        <p className="font-heading text-h2">{isPdf ? 'PDF' : 'Файл'}</p>
        {broken && <p>Не вдалося показати це фото. Відкрийте його окремо.</p>}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={homeworkLink}
        >
          {isPdf ? 'Відкрити PDF' : 'Відкрити файл'}
          <span className="sr-only"> (відкриється нова вкладка)</span>
        </a>
      </div>
    )
  }

  // Повернуте фото вписуємо в поміняні місцями сторони вікна.
  const sideways = turn % 2 === 1
  return (
    <div className="absolute inset-0 overflow-auto">
      <div
        className="relative overflow-hidden"
        style={{ width: `${zoom * 100}cqw`, height: `${zoom * 100}cqh` }}
      >
        <img
          // Нове посилання може збігтися зі старим: key змушує спробувати знову.
          key={attempt}
          src={url}
          alt={label}
          onLoad={() => {
            retried.current = false
          }}
          onError={() => {
            // Перша помилка — мабуть, посилання застаріло: беремо нове.
            if (retried.current) return setBroken(true)
            retried.current = true
            renew()
          }}
          className="absolute top-1/2 left-1/2 max-w-none object-contain"
          style={{
            width: `${zoom * 100}${sideways ? 'cqh' : 'cqw'}`,
            height: `${zoom * 100}${sideways ? 'cqw' : 'cqh'}`,
            transform: `translate(-50%, -50%) rotate(${turn * 90}deg)`,
          }}
        />
      </div>
    </div>
  )
}

/** Файли однієї спроби: гортання, збільшення, поворот. */
export function FileViewer({ files }: { files: HomeworkFile[] }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(0)
  // Поворот памʼятаємо для кожного файлу, поки відкрита ця спроба.
  const [turns, setTurns] = useState<Record<string, number>>({})
  const count = files.length

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (!step || event.altKey || event.ctrlKey || event.metaKey) return
      // У полях стрілки рухають курсор, у вкладках — перемикають вкладки.
      const target = event.target as HTMLElement
      if (target.closest('input, textarea, select, dialog, [role=tablist]'))
        return
      event.preventDefault()
      setIndex((now) => Math.min(count - 1, Math.max(0, now + step)))
      setZoom(0)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count])

  const file = files[index]
  if (!file) return <p className="text-dim">У цій спробі немає файлів.</p>

  function go(step: number) {
    setIndex(index + step)
    setZoom(0)
  }
  const isPdf = /\.pdf$/i.test(file.file_name)

  return (
    <div className="grid gap-3">
      <div className="[container-type:size] relative grid h-[60dvh] min-h-72 place-items-center overflow-hidden rounded-10 bg-photo">
        <Photo
          key={file.path}
          file={file}
          label={`Файл ${index + 1} з ${count}: ${file.file_name}`}
          turn={turns[file.path] ?? 0}
          zoom={zooms[zoom]}
        />
      </div>
      <p aria-live="polite" className="text-label wrap-anywhere">
        {index + 1} з {count}. {file.file_name}
      </p>
      <div className="flex flex-wrap gap-2">
        {count > 1 && (
          <>
            <Button
              variant="outline"
              disabled={index === 0}
              aria-label="Попередній файл"
              onClick={() => go(-1)}
            >
              ←
            </Button>
            <Button
              variant="outline"
              disabled={index === count - 1}
              aria-label="Наступний файл"
              onClick={() => go(1)}
            >
              →
            </Button>
          </>
        )}
        {!isPdf && (
          <>
            <Button
              variant="outline"
              disabled={zoom === 0}
              aria-label="Зменшити"
              onClick={() => setZoom(zoom - 1)}
            >
              −
            </Button>
            <Button
              variant="outline"
              disabled={zoom === zooms.length - 1}
              aria-label="Збільшити"
              onClick={() => setZoom(zoom + 1)}
            >
              +
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                setTurns({
                  ...turns,
                  [file.path]: ((turns[file.path] ?? 0) + 1) % 4,
                })
              }
            >
              Обернути фото
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
