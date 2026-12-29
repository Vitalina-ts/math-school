import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { isUuid } from '../../supabase/functions/invite-user/account.ts'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { fetchTeachers } from '../features/accounts/accounts'
import { fetchSchedule } from '../features/hours/hours'
import { OutsideLessons } from '../features/hours/OutsideLessons'
import { TimeOffForm } from '../features/hours/TimeOffForm'
import { WeekForm } from '../features/hours/WeekForm'
import {
  toWeekDraft,
  type Schedule,
  type WeekDraft,
} from '../features/hours/workingHours'
import { useUnsavedChanges } from '../lib/unsavedChanges'

type Loaded = { schedule: Schedule; name?: string }

function Editor({
  initial,
  teacherId,
}: {
  initial: Schedule
  teacherId?: string
}) {
  const [schedule, setSchedule] = useState(initial)
  // null — не змінювали.
  const [draft, setDraft] = useState<WeekDraft | null>(null)
  const saved = toWeekDraft(schedule.hours)
  const dirty =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(saved)
  const blocker = useUnsavedChanges(dirty)

  return (
    <>
      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <WeekForm
          week={draft ?? saved}
          dirty={dirty}
          teacherId={teacherId}
          onChange={setDraft}
          onSaved={(hours) => {
            setSchedule((current) => ({ ...current, hours }))
            setDraft(null)
          }}
        />
        <div className="grid grid-cols-1 gap-6">
          <TimeOffForm
            timeOff={schedule.timeOff}
            teacherId={teacherId}
            onChange={(timeOff) =>
              setSchedule((current) => ({ ...current, timeOff }))
            }
          />
          <OutsideLessons schedule={schedule} teacherId={teacherId} />
        </div>
      </div>
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Години не збережено"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Не зберігати
            </Button>
          </>
        }
      >
        <p>Якщо перейти зараз, зникнуть зміни у звичайному тижні.</p>
      </Modal>
    </>
  )
}

async function load(teacherId?: string): Promise<Loaded | 'missing' | null> {
  if (teacherId === undefined) {
    const schedule = await fetchSchedule()
    return schedule && { schedule }
  }
  if (!isUuid(teacherId)) return 'missing'
  const [teachers, schedule] = await Promise.all([
    fetchTeachers(),
    fetchSchedule(teacherId),
  ])
  if (!teachers || !schedule) return null
  const teacher = teachers.find(({ id }) => id === teacherId)
  if (!teacher) return 'missing'
  return { schedule, name: `${teacher.first_name} ${teacher.last_name}` }
}

function WorkingHours({ teacherId }: { teacherId?: string }) {
  // undefined — завантажується, null — не вдалося.
  const [data, setData] = useState<Loaded | 'missing' | null>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void load(teacherId).then((result) => {
      if (current) setData(result)
    })
    return () => {
      current = false
    }
  }, [teacherId, attempt])

  const found = data && data !== 'missing' ? data : undefined
  return (
    <>
      <h1 className="font-heading text-h2 wrap-anywhere">
        {data === 'missing' ? 'Викладача не знайдено' : 'Робочі години'}
      </h1>
      {found?.name && (
        <p className="mt-2 font-bold wrap-anywhere">{found.name}</p>
      )}
      {found ? (
        <Editor initial={found.schedule} teacherId={teacherId} />
      ) : (
        <div className="mt-6" role={data === null ? 'alert' : 'status'}>
          {data === undefined && <p>Завантаження…</p>}
          {data === 'missing' && (
            <p>Перевірте адресу або виберіть викладача у списку.</p>
          )}
          {data === null && (
            <>
              <p className="mb-4">
                Не вдалося завантажити робочі години. Перевірте інтернет.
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
      )}
    </>
  )
}

/** Власні години викладача. */
export const TeacherHoursPage = () => <WorkingHours />

/** Ті самі години для адміністратора. */
export function AdminTeacherHoursPage() {
  const { teacherId = '' } = useParams()
  return (
    <>
      <Link
        to={
          isUuid(teacherId) ? `/admin/teachers/${teacherId}` : '/admin/teachers'
        }
        className="mb-3 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        ← До викладача
      </Link>
      <WorkingHours key={teacherId} teacherId={teacherId} />
    </>
  )
}
