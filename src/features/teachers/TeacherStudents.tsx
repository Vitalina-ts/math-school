import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import type { Member } from '../groups/groups'
import { studentStates } from '../students/filters'
import {
  fetchStudent,
  stateTones,
  studentState,
  type Student,
} from '../students/students'
import { AddStudentModal } from './AddStudentModal'
import { RemoveStudentModal } from './RemoveStudentModal'
import type { TeacherProfile } from './teachers'

const linkClass =
  'inline-flex min-h-11 items-center text-blue underline underline-offset-4'

function StudentName({ student }: { student: Member }) {
  const state = studentState(student)
  return (
    <div className="min-w-0 wrap-anywhere">
      <div className="flex flex-wrap items-center gap-x-3">
        <Link
          to={`/admin/students/${student.id}`}
          className={`font-bold ${linkClass}`}
        >
          {student.first_name} {student.last_name}
        </Link>
        {state !== 'active' && (
          <Badge tone={stateTones[state]}>{studentStates[state]}</Badge>
        )}
      </div>
      <p>{student.grade} клас</p>
    </div>
  )
}

type Props = {
  profile: TeacherProfile
  onChanged: () => void
}

const outdated = 'Учня вже передали або додали до групи. Список оновлено.'

export function TeacherStudents({ profile, onChanged }: Props) {
  const { teacher, teachers, students, groups } = profile
  const heading = useRef<HTMLHeadingElement>(null)
  /** Куди піде фокус після вікна: кнопка, що його відкрила, або заголовок. */
  const focusNext = useRef<HTMLElement>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Student | null>(null)
  const [busyId, setBusyId] = useState<string>()
  const [error, setError] = useState<string>()

  // Вікно зникає разом із фокусом. Повертаємо його, коли вікна вже немає.
  const isOpen = adding || removing !== null
  useEffect(() => {
    if (isOpen) return
    focusNext.current?.focus()
    focusNext.current = null
  }, [isOpen])

  function showOutdated() {
    focusNext.current = heading.current
    setRemoving(null)
    setError(outdated)
    onChanged()
  }

  // Кількість майбутніх уроків треба свіжа: про них попереджає вікно.
  async function askRemove(id: string, button: HTMLElement) {
    if (busyId) return
    focusNext.current = button
    setBusyId(id)
    setError(undefined)
    const fresh = await fetchStudent(id)
    setBusyId(undefined)
    if (!fresh) setError(`Не вдалося перевірити уроки учня. ${connectionError}`)
    else if (fresh.teacher_id !== teacher.id) showOutdated()
    else setRemoving(fresh)
  }

  return (
    <section className="rounded-14 border-2 border-line bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="font-heading text-h3">
          Індивідуальні учні
        </h2>
        {teacher.is_active && (
          <Button
            variant="outline"
            onClick={(event) => {
              focusNext.current = event.currentTarget
              setAdding(true)
            }}
          >
            Додати учня
          </Button>
        )}
      </div>
      {!teacher.is_active && (
        <p className="mt-3 text-label">
          Щоб додавати учнів, спершу ввімкніть викладачеві доступ.
        </p>
      )}
      <div className="mt-3 text-label">
        <FormMessage error={error} />
        {students.length === 0 ? (
          <p className="py-2">Індивідуальних учнів поки немає.</p>
        ) : (
          <ul aria-label="Індивідуальні учні">
            {students.map((student) => (
              <li
                key={student.id}
                className="flex items-center justify-between gap-3 border-t-2 border-line py-2.5"
              >
                <StudentName student={student} />
                <Button
                  variant="outline"
                  aria-label={`Прибрати: ${student.first_name} ${student.last_name}`}
                  loading={busyId === student.id}
                  onClick={(event) =>
                    void askRemove(student.id, event.currentTarget)
                  }
                >
                  Прибрати
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2 className="mt-8 font-heading text-h3">Учні в групах</h2>
      <p className="mt-3 text-label">
        Їх додають і прибирають у самій групі: викладача їм дає група.
      </p>
      <div className="mt-3 space-y-5 text-label">
        {groups.length === 0 && <p>Активних груп поки немає.</p>}
        {groups.map((group) => (
          <div key={group.id}>
            <h3>
              <Link
                to={`/admin/groups/${group.id}`}
                className={`font-bold wrap-anywhere ${linkClass}`}
              >
                Група «{group.name}»
              </Link>
            </h3>
            {group.members.length === 0 ? (
              <p>У групі поки немає учнів.</p>
            ) : (
              <ul aria-label={`Учні групи «${group.name}»`}>
                {group.members.map((student) => (
                  <li
                    key={student.id}
                    className="border-t-2 border-line py-2.5"
                  >
                    <StudentName student={student} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {adding && (
        <AddStudentModal
          teacher={teacher}
          teachers={teachers}
          ownIds={students.map(({ id }) => id)}
          onClose={() => {
            setAdding(false)
          }}
          onChanged={onChanged}
        />
      )}
      {removing && (
        <RemoveStudentModal
          student={removing}
          teacher={teacher}
          teachers={teachers}
          onClose={() => {
            setRemoving(null)
          }}
          onRemoved={() => {
            focusNext.current = heading.current
            setRemoving(null)
            onChanged()
          }}
          onOutdated={showOutdated}
        />
      )}
    </section>
  )
}
