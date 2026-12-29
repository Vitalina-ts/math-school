import { useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { TextArea, TextField } from '../../components/ui/Field'
import { FormMessage } from '../auth/FormMessage'
import {
  emptyItem,
  parts,
  type PartId,
  type Photo,
  type SiteContent,
  type SiteErrors,
  type TextField as Field,
} from './site'
import { photoAccept, prepareSitePhoto } from './siteApi'

type Value = Record<string, unknown>
type Shared = {
  errors: SiteErrors
  photoUrl: (path: string) => string | undefined
  /** Повертає майбутню назву файлу. */
  onNewPhoto: (file: File) => string
}

/** id поля на сторінці, щоб поставити фокус на перше з помилкою. */
export const fieldId = (at: string) => `site-${at.replaceAll('.', '-')}`

function PhotoField({
  at,
  photo,
  isStandard,
  onChange,
  errors,
  photoUrl,
  onNewPhoto,
}: Shared & {
  at: string
  photo: Photo
  /** Без вибраного фото на сайті є звичайне. */
  isStandard: boolean
  onChange: (photo: Photo) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const url = photo.path ? photoUrl(photo.path) : undefined

  async function pick(file: File) {
    setBusy(true)
    setError(undefined)
    try {
      const ready = await prepareSitePhoto(file)
      // Опис старого фото новому не підходить.
      onChange({ path: onNewPhoto(ready), alt: '' })
    } catch (problem) {
      setError((problem as Error).message)
    }
    setBusy(false)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-label font-medium">Фото</p>
      {photo.path && (
        <div className="aspect-4/3 w-40 overflow-hidden rounded-10 bg-photo">
          {url && <img src={url} alt="" className="size-full object-cover" />}
        </div>
      )}
      {!photo.path && isStandard && (
        <p className="text-label text-dim">Зараз стоїть звичайне фото сайту.</p>
      )}
      <input
        ref={input}
        type="file"
        accept={photoAccept}
        aria-label="Файл фото"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void pick(file)
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          loading={busy}
          onClick={() => input.current?.click()}
        >
          {photo.path ? 'Замінити фото' : 'Вибрати фото'}
        </Button>
        {photo.path && (
          <Button
            variant="danger"
            onClick={() => onChange({ path: null, alt: '' })}
          >
            Прибрати фото
          </Button>
        )}
      </div>
      <p className="text-label text-dim">JPEG, PNG або WebP до 10 МБ.</p>
      <FormMessage error={error} />
      {(photo.path || isStandard) && (
        <TextField
          id={fieldId(`${at}.photo`)}
          label="Що на фото"
          hint="Для тих, хто його не бачить."
          maxLength={150}
          value={photo.alt}
          error={errors[`${at}.photo`]}
          onChange={(event) => onChange({ ...photo, alt: event.target.value })}
        />
      )}
    </div>
  )
}

function Fields({
  at,
  fields,
  value,
  errors,
  onChange,
}: {
  at: string
  fields: Field[]
  value: Value
  errors: SiteErrors
  onChange: (patch: Value) => void
}) {
  return fields.map(({ key, label, max, optional, long, hint }) => {
    const Input = long ? TextArea : TextField
    return (
      <Input
        key={key}
        id={fieldId(`${at}.${key}`)}
        label={optional ? `${label}, за бажанням` : label}
        hint={hint}
        maxLength={max}
        value={String(value[key])}
        error={errors[`${at}.${key}`]}
        onChange={(event) => onChange({ [key]: event.target.value })}
      />
    )
  })
}

export function SiteFields({
  content,
  onChange,
  onPartFocus,
  ...shared
}: Shared & {
  content: SiteContent
  onChange: (change: (content: SiteContent) => SiteContent) => void
  onPartFocus: (id: PartId) => void
}) {
  const { errors } = shared
  return parts.map(({ id, title, fields, hasPhoto, list }) => {
    const value = content[id] as Value
    const items = (value.items ?? []) as Value[]
    const patch = (next: (value: Value) => Value) =>
      onChange((current) => ({
        ...current,
        [id]: { ...current[id], ...next(current[id] as Value) },
      }))
    const patchItems = (next: (items: Value[]) => Value[]) =>
      patch((current) => ({ items: next(current.items as Value[]) }))
    const patchItem = (index: number, change: Value) =>
      patchItems((all) =>
        all.map((item, at) => (at === index ? { ...item, ...change } : item)),
      )

    return (
      <section
        key={id}
        aria-labelledby={`site-part-${id}`}
        onFocus={() => onPartFocus(id)}
      >
        <Card>
          <h2 id={`site-part-${id}`} className="font-heading text-h3">
            {title}
          </h2>
          <div className="mt-5 flex flex-col gap-5">
            <Fields
              at={id}
              fields={fields}
              value={value}
              errors={errors}
              onChange={(change) => patch(() => change)}
            />
            {id === 'contacts' && (
              <p className="text-label text-dim">
                Порожніх контактів на сайті не буде.
              </p>
            )}
            {hasPhoto && (
              <PhotoField
                {...shared}
                at={id}
                isStandard
                photo={value.photo as Photo}
                onChange={(photo) => patch(() => ({ photo }))}
              />
            )}
            {id === 'teachers' && (
              <p className="text-label text-dim">
                {items.length === 0 &&
                  'Доки викладачів немає, цієї секції на сайті не видно. '}
                Додавайте лише тих, хто письмово погодився на публікацію.
              </p>
            )}
            {list && items.length > 0 && (
              <ul className="flex flex-col gap-5">
                {items.map((item, index) => (
                  <li
                    key={index}
                    className="flex flex-col gap-4 border-t-2 border-line pt-5"
                  >
                    <h3 className="text-label font-bold">
                      {list.item} {index + 1}
                    </h3>
                    <Fields
                      at={`${id}.${index}`}
                      fields={list.fields}
                      value={item}
                      errors={errors}
                      onChange={(change) => patchItem(index, change)}
                    />
                    {list.hasPhoto && (
                      <PhotoField
                        {...shared}
                        // Прибрали сусіда — чужа помилка не має лишитися тут.
                        key={items.length}
                        at={`${id}.${index}`}
                        isStandard={false}
                        photo={item.photo as Photo}
                        onChange={(photo) => patchItem(index, { photo })}
                      />
                    )}
                    {items.length > list.min && (
                      <div>
                        <Button
                          variant="danger"
                          aria-label={`${list.remove} ${index + 1}`}
                          onClick={() =>
                            patchItems((all) =>
                              all.filter((_, at) => at !== index),
                            )
                          }
                        >
                          {list.remove}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {list?.add && items.length < list.max && (
              <div>
                <Button
                  variant="outline"
                  onClick={() => patchItems((all) => [...all, emptyItem(id)])}
                >
                  {list.add}
                </Button>
              </div>
            )}
          </div>
        </Card>
      </section>
    )
  })
}
