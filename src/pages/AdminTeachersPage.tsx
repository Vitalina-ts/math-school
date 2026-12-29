import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { fetchTeachers, type Teacher } from '../features/accounts/accounts'
import { InviteModal } from '../features/accounts/InviteModal'
import { TeacherAccess } from '../features/teachers/TeacherAccess'

const avatarColors = ['bg-yel', 'bg-lav', 'bg-mint', 'bg-peach', 'bg-pink']

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-t-2 border-line py-2 text-label">
      <dt className="shrink-0">{label}</dt>
      <dd className="min-w-0 text-right font-bold wrap-break-word">
        {children}
      </dd>
    </div>
  )
}

function TeacherCard({
  teacher,
  color,
  reload,
}: {
  teacher: Teacher
  color: string
  reload: () => Promise<Teacher[] | null>
}) {
  const name = `${teacher.first_name} ${teacher.last_name}`

  return (
    <Card>
      <div className="flex items-start gap-4 pb-4">
        <span
          aria-hidden="true"
          className={`grid size-16 shrink-0 place-items-center rounded-10 font-heading text-h3 ${color}`}
        >
          {teacher.first_name[0]}
          {teacher.last_name[0]}
        </span>
        <div className="min-w-0">
          <h2 className="text-h3 wrap-anywhere">
            {/* Посилання накриває всю картку, кнопки лежать вище. */}
            <Link
              to={`/admin/teachers/${teacher.id}`}
              className="text-blue underline underline-offset-4 after:absolute after:inset-0 after:rounded-14 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-blue"
            >
              {name}
            </Link>
          </h2>
          <p className="mt-1 text-label wrap-anywhere">{teacher.email}</p>
          <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
            {!teacher.is_active && <Badge tone="pink">Доступ вимкнено</Badge>}
            {teacher.is_pending && <Badge>Ще не увійшов</Badge>}
          </div>
        </div>
      </div>
      <dl>
        <Row label="Учні">{teacher.student_count}</Row>
        <Row label="Групи">{teacher.group_names.length}</Row>
        <Row label="Уроки цього тижня">{teacher.week_lesson_count}</Row>
      </dl>
      <div className="relative z-10 mt-3 w-fit">
        <TeacherAccess
          teacher={teacher}
          reload={async () =>
            (await reload())?.find(({ id }) => id === teacher.id) ?? null
          }
        />
      </div>
    </Card>
  )
}

export function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [inviting, setInviting] = useState(false)

  const reload = useCallback(
    () =>
      fetchTeachers().then((result) => {
        setFailed(result === null)
        if (result) setTeachers(result)
        return result
      }),
    [],
  )
  useEffect(() => {
    void reload()
  }, [reload])

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-h2">Викладачі</h1>
        <Button onClick={() => setInviting(true)}>Запросити викладача</Button>
      </div>
      {teachers ? (
        teachers.length > 0 ? (
          <ul className="mt-6 grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
            {teachers.map((teacher, index) => (
              <li key={teacher.id} className="relative">
                <TeacherCard
                  teacher={teacher}
                  color={avatarColors[index % avatarColors.length]}
                  reload={reload}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6">Викладачів ще немає. Запросіть першого.</p>
        )
      ) : (
        <div className="mt-6" role={failed ? 'alert' : 'status'}>
          {failed ? (
            <>
              <p className="mb-4">
                Не вдалося завантажити викладачів. Перевірте інтернет.
              </p>
              <Button onClick={() => void reload()}>Спробувати ще раз</Button>
            </>
          ) : (
            <p>Завантаження…</p>
          )}
        </div>
      )}
      <InviteModal
        role="teacher"
        open={inviting}
        onClose={() => setInviting(false)}
        onInvited={() => void reload()}
      />
    </>
  )
}
