import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { FormMessage } from '../features/auth/FormMessage'
import {
  findErrors,
  isSameSite,
  startSite,
  trimSite,
  type PartId,
  type SiteContent,
  type SiteErrors,
} from '../features/site/site'
import {
  cleanAbandonedPhotos,
  fetchSiteVersions,
  saveSite,
  type NewPhotos,
  type SiteVersion,
} from '../features/site/siteApi'
import { fieldId, SiteFields } from '../features/site/SiteFields'
import { SitePreview } from '../features/site/SitePreview'
import { SiteVersions } from '../features/site/SiteVersions'
import { useSitePhotos } from '../features/site/usePublishedSite'
import { useUnsavedChanges } from '../lib/unsavedChanges'

function SiteEditor({ initial }: { initial: SiteVersion[] }) {
  const toast = useToast()
  const [versions, setVersions] = useState(initial)
  const [saved, setSaved] = useState(initial[0]?.content ?? startSite)
  const [seen, setSeen] = useState(initial[0]?.revision ?? 0)
  // Чи є збережена чернетка, якої ще немає на сайті.
  const [hasDraft, setHasDraft] = useState(
    initial.length > 0 && !initial[0].published_at,
  )
  const [content, setContent] = useState(saved)
  const [photos, setPhotos] = useState<NewPhotos>({})
  const [errors, setErrors] = useState<SiteErrors>({})
  const [formError, setFormError] = useState<string>()
  const [saving, setSaving] = useState<'draft' | 'publish'>()
  const [part, setPart] = useState<PartId>()
  const [view, setView] = useState<'edit' | 'preview'>('edit')
  const [restoring, setRestoring] = useState<SiteVersion>()
  const top = useRef<HTMLHeadingElement>(null)

  const dirty = !isSameSite(saved, content)
  const blocker = useUnsavedChanges(dirty)
  const signedUrl = useSitePhotos(content)
  const photoUrl = (path: string) => photos[path]?.url ?? signedUrl(path)
  const published = versions.filter(({ published_at }) => published_at)

  function change(next: (content: SiteContent) => SiteContent) {
    setContent(next)
    setErrors({})
    setFormError(undefined)
  }

  function addPhoto(file: File) {
    const path = crypto.randomUUID()
    const url = URL.createObjectURL(file)
    setPhotos((all) => ({ ...all, [path]: { file, url } }))
    return path
  }

  async function save(publish: boolean) {
    const ready = trimSite(content)
    const found = publish ? findErrors(ready) : {}
    setErrors(found)
    setFormError(undefined)
    const [first] = Object.keys(found)
    if (first) {
      setView('edit')
      setFormError('Не опубліковано: виправте позначені поля.')
      // Поле може бути на схованій половині: чекаємо, доки її покажуть.
      requestAnimationFrame(() =>
        document.getElementById(fieldId(first))?.focus(),
      )
      return
    }
    setSaving(publish ? 'publish' : 'draft')
    const result = await saveSite(ready, photos, seen, publish)
    setSaving(undefined)
    if ('error' in result) return setFormError(result.error)

    setSeen(result.revision)
    setSaved(ready)
    // Доки зберігали, могли дописати ще: цього не губимо.
    setContent((current) => (current === content ? ready : current))
    setHasDraft(!publish)
    toast(
      publish
        ? 'Опубліковано. Зміни вже на сайті.'
        : 'Чернетку збережено. На сайті поки нічого не змінилося.',
    )
    const fresh = await fetchSiteVersions()
    if (fresh) setVersions(fresh)
  }

  function restore(version: SiteVersion) {
    change(() => version.content)
    setRestoring(undefined)
    setView('edit')
    toast(
      'Версію повернуто в редактор. Щоб вона зʼявилася на сайті, опублікуйте.',
    )
    top.current?.focus()
  }

  const state = dirty
    ? 'Є незбережені зміни.'
    : hasDraft
      ? 'Чернетку збережено, на сайті її ще немає.'
      : published.length > 0
        ? 'На сайті саме ці тексти.'
        : 'На сайті початкові тексти.'

  return (
    <>
      <h1 ref={top} tabIndex={-1} className="font-heading text-h2">
        Сайт
      </h1>
      <p className="mt-2">Тексти, ціни й фото головної сторінки.</p>
      <div className="sticky top-0 z-10 -mx-4 mt-4 border-b-2 border-line bg-paper px-4 py-3 md:-mx-8 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            loading={saving === 'draft'}
            disabled={saving === 'publish'}
            onClick={() => void save(false)}
          >
            Зберегти чернетку
          </Button>
          <Button
            loading={saving === 'publish'}
            disabled={saving === 'draft'}
            onClick={() => void save(true)}
          >
            Опублікувати
          </Button>
          <p role="status" className="text-label">
            {state}
          </p>
        </div>
        <FormMessage error={formError} />
      </div>
      <div
        role="group"
        aria-label="Що показати"
        className="mt-4 flex gap-2 xl:hidden"
      >
        {(['edit', 'preview'] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className="min-h-12 cursor-pointer rounded-10 bg-tab px-5 text-label font-bold aria-pressed:bg-ink aria-pressed:text-white"
          >
            {id === 'edit' ? 'Зміни' : 'Перегляд'}
          </button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div
          className={`flex min-w-0 flex-col gap-5 [&_button]:scroll-mt-40 [&_input]:scroll-mt-40 [&_textarea]:scroll-mt-40 ${view === 'edit' ? '' : 'max-xl:hidden'}`}
        >
          <SiteFields
            content={content}
            errors={errors}
            photoUrl={photoUrl}
            onNewPhoto={addPhoto}
            onChange={change}
            onPartFocus={setPart}
          />
          <SiteVersions versions={published} onRestore={setRestoring} />
        </div>
        <div
          className={`min-w-0 xl:sticky xl:top-28 ${view === 'preview' ? '' : 'max-xl:hidden'}`}
        >
          <SitePreview content={content} photoUrl={photoUrl} part={part} />
        </div>
      </div>
      <Modal
        open={!!restoring}
        onClose={() => setRestoring(undefined)}
        title="Повернути цю версію?"
        actions={
          <>
            <Button onClick={() => restoring && restore(restoring)}>
              Повернути
            </Button>
            <Button variant="outline" onClick={() => setRestoring(undefined)}>
              Скасувати
            </Button>
          </>
        }
      >
        <p>
          Тексти в редакторі заміняться на старі.
          {(dirty || hasDraft) && ' Ваші неопубліковані зміни зникнуть.'} Сайт
          не зміниться, доки ви не натиснете «Опублікувати».
        </p>
      </Modal>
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
        <p>Якщо перейти зараз, зникнуть зміни на сторінці «Сайт».</p>
      </Modal>
    </>
  )
}

/** Редактор головної сторінки. */
export function AdminSitePage() {
  // undefined — ще завантажується, null — не вдалося.
  const [versions, setVersions] = useState<SiteVersion[] | null>()
  const load = useCallback(() => fetchSiteVersions().then(setVersions), [])

  useEffect(() => {
    void load()
    void cleanAbandonedPhotos()
  }, [load])

  if (versions) return <SiteEditor initial={versions} />
  return (
    <>
      <h1 className="font-heading text-h2">Сайт</h1>
      <div className="mt-6" role={versions === null ? 'alert' : 'status'}>
        {versions === null ? (
          <>
            <p className="mb-4">
              Не вдалося завантажити тексти сайту. Перевірте інтернет.
            </p>
            <Button
              onClick={() => {
                setVersions(undefined)
                void load()
              }}
            >
              Спробувати ще раз
            </Button>
          </>
        ) : (
          <p>Завантаження…</p>
        )}
      </div>
    </>
  )
}
