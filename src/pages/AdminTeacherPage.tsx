import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { isUuid } from '../../supabase/functions/invite-user/account.ts'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { homeworkLink } from '../features/homework/homeworkStyles'
import type { NameDraft } from '../features/teachers/nameDraft'
import { TeacherAccess } from '../features/teachers/TeacherAccess'
import { TeacherForm } from '../features/teachers/TeacherForm'
import {
  fetchTeacherProfile,
  type TeacherProfile,
} from '../features/teachers/teachers'
import { TeacherStudents } from '../features/teachers/TeacherStudents'
import { useUnsavedChanges } from '../lib/unsavedChanges'

const load = async (id: string) =>
  isUuid(id) ? fetchTeacherProfile(id) : 'missing'

function Profile({ initial }: { initial: TeacherProfile }) {
  const [profile, setProfile] = useState(initial)
  // null — не змінювали.
  const [draft, setDraft] = useState<NameDraft | null>(null)
  const [stale, setStale] = useState(false)
  const { teacher } = profile
  const saved = { firstName: teacher.first_name, lastName: teacher.last_name }
  const dirty =
    draft !== null &&
    (draft.firstName !== saved.firstName || draft.lastName !== saved.lastName)
  const blocker = useUnsavedChanges(dirty)

  async function reload() {
    const fresh = await load(teacher.id)
    const loaded = fresh !== null && fresh !== 'missing'
    setStale(!loaded)
    if (!loaded) return null
    setProfile(fresh)
    return fresh.teacher
  }

  return (
    <>
      <h1 className="font-heading text-h2 wrap-anywhere">
        {teacher.first_name} {teacher.last_name}
      </h1>
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        {!teacher.is_active && <Badge tone="pink">Доступ вимкнено</Badge>}
        {teacher.is_pending && <Badge>Ще не увійшов</Badge>}
      </div>
      <div className="mt-5 flex flex-wrap items-start gap-3">
        <TeacherAccess teacher={teacher} reload={reload} />
        <Link to="hours" className={homeworkLink}>
          Робочі години
        </Link>
      </div>
      {stale && (
        <div role="alert" className="mt-5 space-y-3">
          <p>Не вдалося оновити дані. Перевірте інтернет.</p>
          <Button variant="outline" onClick={() => void reload()}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <TeacherForm
          teacher={teacher}
          draft={draft ?? saved}
          dirty={dirty}
          onChange={setDraft}
          onSaved={(name) => {
            setProfile((current) => ({
              ...current,
              teacher: { ...current.teacher, ...name },
            }))
            setDraft(null)
          }}
        />
        <TeacherStudents profile={profile} onChanged={() => void reload()} />
      </div>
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
        <p>Якщо перейти зараз, зникнуть зміни в даних викладача.</p>
      </Modal>
    </>
  )
}

function Loader({ id }: { id: string }) {
  // undefined — ще завантажується, null — не вдалося.
  const [data, setData] = useState<TeacherProfile | 'missing' | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void load(id).then((result) => {
      if (current) setData(result)
    })
    return () => {
      current = false
    }
  }, [id, attempt])

  if (data && data !== 'missing') return <Profile initial={data} />
  return (
    <>
      <h1 className="font-heading text-h2">
        {data === 'missing' ? 'Викладача не знайдено' : 'Викладач'}
      </h1>
      <div className="mt-6" role={data === null ? 'alert' : 'status'}>
        {data === undefined && <p>Завантаження…</p>}
        {data === 'missing' && (
          <p>Перевірте адресу або виберіть викладача у списку.</p>
        )}
        {data === null && (
          <>
            <p className="mb-4">
              Не вдалося завантажити викладача. Перевірте інтернет.
            </p>
            <Button
              onClick={() => {
                setData(undefined)
                setAttempt(attempt + 1)
              }}
            >
              Спробувати ще раз
            </Button>
          </>
        )}
      </div>
    </>
  )
}

/** Дані викладача та його учні. */
export function AdminTeacherPage() {
  const { teacherId = '' } = useParams()
  return (
    <>
      <Link
        to="/admin/teachers"
        className="mb-3 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        ← Усі викладачі
      </Link>
      <Loader key={teacherId} id={teacherId} />
    </>
  )
}
