import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import {
  Checkbox,
  Select,
  TextArea,
  TextField,
} from '../../components/ui/Field'
import { useToast } from '../../components/ui/Toast'
import { fromKyivFields, toKyivFields } from '../../lib/dates'
import {
  homeworkFileError,
  homeworkFileTypes,
  openHomeworkFile,
} from '../../lib/homeworkFiles'
import { isHttpsUrl } from '../../lib/httpsUrl'
import { FormMessage } from '../auth/FormMessage'
import { MaterialPicker } from '../library/MaterialPicker'
import {
  getHomeworkForm,
  saveHomework,
  type HomeworkMaterial,
} from './homework'
import { homeworkLink } from './homeworkStyles'

const homeworkPage = '/teacher/homework'

export function HomeworkForm({ assignmentId }: { assignmentId?: string }) {
  const [data, setData] =
    useState<Awaited<ReturnType<typeof getHomeworkForm>>>()
  const [loadError, setLoadError] = useState<string>()
  const [reload, setReload] = useState(0)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState<'student' | 'group'>('student')
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string>()
  const [removed, setRemoved] = useState<string[]>([])
  const [materials, setMaterials] = useState<HomeworkMaterial[]>([])
  const [picking, setPicking] = useState(false)
  const draftId = useRef<string>(null)
  const navigate = useNavigate()
  const toast = useToast()

  useEffect(() => {
    let active = true
    void getHomeworkForm(assignmentId).then(
      (result) => {
        if (!active) return
        setData(result)
        setMaterials(
          result?.task?.assignment_materials.map((row) => row.materials) ?? [],
        )
        if (
          result &&
          !result.targets.some((target) => target.kind === 'student')
        )
          setKind('group')
      },
      (error: Error) => {
        if (active) setLoadError(error.message)
      },
    )
    return () => {
      active = false
    }
  }, [assignmentId, reload])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !data) return

    const fields = new FormData(event.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const title = value('title')
    const link = value('link')
    const time = value('due')
    const due = time && fromKyivFields(...(time.split('T') as [string, string]))
    const target = data.targets.find(
      ({ id, kind: type }) => id === value('target') && type === kind,
    )
    if (!assignmentId && !target) return setError('Виберіть учня або групу.')
    if (!title) return setError('Введіть назву завдання.')
    if (time && !due) return setError('Виберіть дійсний час за Києвом.')
    if (link && !isHttpsUrl(link))
      return setError('Введіть посилання, яке починається з https://.')

    setError(undefined)
    setBusy(true)
    try {
      const cleaned = await saveHomework({
        id: assignmentId ?? (draftId.current ??= crypto.randomUUID()),
        create: !assignmentId,
        target,
        title,
        description: value('description') || null,
        link_url: link || null,
        due_at: due ? due.toISOString() : null,
        uploads: files,
        remove: removed,
        materials: materials.map(({ id }) => id),
      })
      toast(
        cleaned
          ? 'Завдання збережено.'
          : 'Завдання збережено. Файли ще очікують на очищення.',
      )
      void navigate(homeworkPage)
    } catch (error) {
      setError((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function openFile(path: string, name: string) {
    try {
      await openHomeworkFile(path, name)
    } catch (error) {
      setError((error as Error).message)
    }
  }

  const task = data?.task
  const due = task?.due_at ? toKyivFields(task.due_at) : null
  const noTargets = data && !assignmentId && !data.targets.length

  return (
    <div className="grid max-w-2xl gap-5">
      <Link to={homeworkPage} className={`${homeworkLink} justify-self-start`}>
        До домашніх завдань
      </Link>
      <h1 className="font-heading text-h2">
        {assignmentId ? 'Змінити завдання' : 'Створити завдання'}
      </h1>
      {data === undefined && !loadError && (
        <p role="status">Завантажуємо форму…</p>
      )}
      {loadError && (
        <div className="grid justify-items-start gap-3">
          <FormMessage error={loadError} />
          <Button
            variant="outline"
            onClick={() => {
              setLoadError(undefined)
              setReload((count) => count + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {data === null && (
        <p>
          Це завдання вже не можна змінити: його здали або видалили. Усі
          завдання є у списку.
        </p>
      )}
      {noTargets ? (
        <p className="text-dim">У вас поки немає активних учнів або груп.</p>
      ) : (
        data && (
          <form
            onSubmit={submit}
            className="min-w-0 rounded-14 border-2 border-line bg-white p-4 sm:p-6"
          >
            <fieldset disabled={busy} className="grid min-w-0 gap-4">
              {!assignmentId && (
                <>
                  <Select
                    label="Кому"
                    value={kind}
                    onChange={(event) => {
                      setKind(
                        event.currentTarget.value === 'group'
                          ? 'group'
                          : 'student',
                      )
                    }}
                  >
                    <option value="student">Учню</option>
                    <option value="group">Групі</option>
                  </Select>
                  <Select
                    key={kind}
                    name="target"
                    label={kind === 'student' ? 'Учень' : 'Група'}
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      {kind === 'student' ? 'Виберіть учня' : 'Виберіть групу'}
                    </option>
                    {data.targets
                      .filter((target) => target.kind === kind)
                      .map((target) => (
                        <option key={target.id} value={target.id}>
                          {target.label}
                        </option>
                      ))}
                  </Select>
                </>
              )}
              <TextField
                name="title"
                label="Назва"
                required
                defaultValue={task?.title}
              />
              <TextArea
                name="description"
                label="Опис"
                defaultValue={task?.description ?? ''}
              />
              <TextField
                name="due"
                label="Термін"
                type="datetime-local"
                hint="Час за Києвом"
                defaultValue={due ? `${due.date}T${due.time}` : ''}
              />
              <TextField
                name="link"
                label="Посилання"
                type="url"
                placeholder="https://"
                defaultValue={task?.link_url ?? ''}
              />
              {task?.assignment_files.map((file) => (
                <div
                  key={file.path}
                  className="grid justify-items-start gap-1 break-all"
                >
                  <Button
                    variant="outline"
                    onClick={() => openFile(file.path, file.file_name)}
                  >
                    {file.file_name}
                  </Button>
                  <Checkbox
                    label={`Видалити файл ${file.file_name}`}
                    checked={removed.includes(file.path)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked
                      setRemoved((paths) =>
                        checked
                          ? [...paths, file.path]
                          : paths.filter((path) => path !== file.path),
                      )
                    }}
                  />
                </div>
              ))}
              <TextField
                type="file"
                label="Файли"
                multiple
                accept={homeworkFileTypes.join(',')}
                hint="JPEG, PNG, WebP або PDF. До 10 МБ на файл."
                error={fileError}
                onChange={(event) => {
                  const selected = Array.from(event.currentTarget.files ?? [])
                  const invalid = selected.find((file) =>
                    homeworkFileError(file),
                  )
                  setFileError(
                    invalid
                      ? `${invalid.name}: файли не додано. ${homeworkFileError(invalid)}`
                      : undefined,
                  )
                  setFiles(invalid ? [] : selected)
                  if (invalid) event.currentTarget.value = ''
                }}
              />
              <div className="grid justify-items-start gap-3">
                {materials.length > 0 && (
                  <ul
                    aria-label="Матеріали з бібліотеки"
                    className="w-full divide-y-2 divide-line border-y-2 border-line"
                  >
                    {materials.map(({ id, title }) => (
                      <li
                        key={id}
                        className="flex flex-wrap items-center justify-between gap-3 py-2"
                      >
                        <span className="min-w-0 text-label font-bold wrap-anywhere">
                          {title}
                        </span>
                        <Button
                          variant="outline"
                          aria-label={`Прибрати із завдання: ${title}`}
                          onClick={() =>
                            setMaterials((chosen) =>
                              chosen.filter((material) => material.id !== id),
                            )
                          }
                        >
                          Прибрати
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <Button variant="outline" onClick={() => setPicking(true)}>
                  Додати з бібліотеки
                </Button>
              </div>
              <FormMessage error={error} />
              <div className="flex flex-wrap gap-3">
                <Button type="submit" loading={busy}>
                  Зберегти завдання
                </Button>
              </div>
            </fieldset>
          </form>
        )
      )}
      {/* Поза формою: Enter у пошуку не має зберігати завдання. */}
      <MaterialPicker
        open={picking}
        chosen={materials.map(({ id }) => id)}
        onClose={() => setPicking(false)}
        onChange={(material, checked) =>
          setMaterials((chosen) => [
            ...chosen.filter(({ id }) => id !== material.id),
            ...(checked ? [material] : []),
          ])
        }
      />
    </div>
  )
}
