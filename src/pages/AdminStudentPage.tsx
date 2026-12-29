import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { isUuid } from '../../supabase/functions/invite-user/account.ts'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import {
  fetchAccount,
  fetchTeachers,
  type Teacher,
} from '../features/accounts/accounts'
import { ResendButton } from '../features/accounts/ResendButton'
import { leadSummary } from '../features/admin-leads/leadText'
import { LessonPrice } from '../features/payments/LessonPrice'
import { StudentAccount } from '../features/payments/StudentAccount'
import { studentStates } from '../features/students/filters'
import { StudentActions } from '../features/students/StudentActions'
import { colorClass } from '../features/students/studentColors'
import { StudentForm } from '../features/students/StudentForm'
import {
  isChanged,
  toDraft,
  type StudentDraft,
} from '../features/students/studentDraft'
import { StudentNotes } from '../features/students/StudentNotes'
import {
  fetchProfile,
  stateTones,
  studentState,
  type Profile,
  type Student,
} from '../features/students/students'
import { useUnsavedChanges } from '../lib/unsavedChanges'

type Data = Profile & {
  teachers: Teacher[]
  account: Awaited<ReturnType<typeof fetchAccount>>
}

async function load(id: string): Promise<Data | 'missing' | null> {
  if (!isUuid(id)) return 'missing'
  const [profile, teachers, account] = await Promise.all([
    fetchProfile(id),
    fetchTeachers(),
    fetchAccount(id),
  ])
  if (profile === 'missing') return profile
  return profile && teachers && { ...profile, teachers, account }
}

function StudentProfile({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial)
  // null — не змінювали.
  const [draft, setDraft] = useState<StudentDraft | null>(null)
  const [noteDraft, setNoteDraft] = useState<string | null>(null)

  const { student, teachers, account, userId } = data
  const own = data.notes.find((note) => note.author_id === userId)
  const saved = toDraft(student)
  const formDirty = draft !== null && isChanged(saved, draft)
  const noteDirty = noteDraft !== null && noteDraft.trim() !== (own?.body ?? '')
  const blocker = useUnsavedChanges(formDirty || noteDirty)

  const patch = (change: Partial<Student>) =>
    setData((current) => ({
      ...current,
      student: { ...current.student, ...change },
    }))

  // Група й кількість уроків могли змінитися. Якщо не вдалося — лишаємо старе.
  async function refresh() {
    const fresh = await load(student.id)
    if (fresh && fresh !== 'missing') setData(fresh)
  }

  const state = studentState(student)
  const teacher = teachers.find(({ id }) => id === student.teacher_id)
  const teacherLine = teacher
    ? `Викладач: ${teacher.first_name} ${teacher.last_name}`
    : student.group_name
      ? `Група «${student.group_name}», викладач: ${student.group_teacher_name}`
      : student.format === 'individual'
        ? 'Без викладача'
        : 'Учня ще не додано до групи'

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="min-w-0 font-heading text-h2 wrap-anywhere">
          {student.first_name} {student.last_name}
        </h1>
        <StudentActions student={student} onChange={patch} />
      </div>
      <div className="mt-5 flex items-start gap-4 rounded-14 border-2 border-line bg-white p-5">
        <span
          aria-hidden="true"
          className={`grid size-16 shrink-0 place-items-center rounded-10 font-heading text-h3 ${colorClass(student.color)}`}
        >
          {student.first_name[0]}
          {student.last_name[0]}
        </span>
        <div className="min-w-0 space-y-1.5 text-label wrap-anywhere">
          <p className="font-bold">{leadSummary(student)}</p>
          <p>{teacherLine}</p>
          <p>{account?.email ?? 'Пошту не вдалося завантажити'}</p>
          <div className="flex flex-wrap gap-2">
            <Badge tone={stateTones[state]}>{studentStates[state]}</Badge>
            {account?.is_pending && <Badge>Ще не увійшов</Badge>}
          </div>
          {account?.is_pending && student.is_active && (
            <div className="pt-2">
              <ResendButton
                id={student.id}
                email={account.email}
                onOutdated={() => void refresh()}
              />
            </div>
          )}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <StudentForm
          student={student}
          teachers={teachers}
          draft={draft ?? saved}
          dirty={formDirty}
          onChange={setDraft}
          onSaved={(changes) => {
            patch(changes)
            setDraft(null)
            void refresh()
          }}
          onOutdated={() => void refresh()}
        />
        <div className="space-y-6">
          {/* Звичайна ціна залежить від формату: змінили його — питаємо знову. */}
          <LessonPrice key={student.format} studentId={student.id} />
          <StudentAccount studentId={student.id} />
          <StudentNotes
            studentId={student.id}
            own={own}
            others={data.notes.filter((note) => note !== own)}
            text={noteDraft ?? own?.body ?? ''}
            dirty={noteDirty}
            onChange={setNoteDraft}
            onSaved={({ id, body }) => {
              const rest = data.notes.filter((note) => note !== own)
              const created_at = own?.created_at ?? new Date().toISOString()
              const note = { created_at, author_id: userId, author: null }
              setData({
                ...data,
                notes: id ? [{ ...note, id, body }, ...rest] : rest,
              })
              setNoteDraft(null)
            }}
          />
        </div>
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
        <p>
          Якщо перейти зараз, зникнуть зміни
          {formDirty && noteDirty
            ? ' в даних учня й у нотатці'
            : formDirty
              ? ' в даних учня'
              : ' в нотатці'}
          .
        </p>
      </Modal>
    </>
  )
}

function StudentLoader({ id }: { id: string }) {
  // undefined — ще завантажується, null — не вдалося.
  const [data, setData] = useState<Data | 'missing' | null>()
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

  if (data && data !== 'missing') return <StudentProfile initial={data} />
  return (
    <>
      <h1 className="font-heading text-h2">
        {data === 'missing' ? 'Учня не знайдено' : 'Учень'}
      </h1>
      <div className="mt-6" role={data === null ? 'alert' : 'status'}>
        {data === undefined && <p>Завантаження…</p>}
        {data === 'missing' && (
          <p>Перевірте адресу або знайдіть учня у списку.</p>
        )}
        {data === null && (
          <>
            <p className="mb-4">
              Не вдалося завантажити учня. Перевірте інтернет.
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

export function AdminStudentPage() {
  const { studentId = '' } = useParams()
  const { state } = useLocation()
  // Повертаємо до списку з тими самими фільтрами.
  const search = typeof state?.search === 'string' ? state.search : ''

  return (
    <>
      <Link
        to={{ pathname: '/admin/students', search }}
        className="mb-3 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        ← Усі учні
      </Link>
      <StudentLoader key={studentId} id={studentId} />
    </>
  )
}
