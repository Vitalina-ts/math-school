import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { connectionError, setAccess } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { setStudentStatus, type Student } from './students'

type Props = {
  student: Student
  onChange: (change: Partial<Student>) => void
}

/** Пауза й доступ зберігаються одразу й не чіпають незбережених полів. */
export function StudentActions({ student, onChange }: Props) {
  const showToast = useToast()
  const [saving, setSaving] = useState<'status' | 'access'>()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()
  const paused = student.status === 'paused'

  async function run(
    kind: 'status' | 'access',
    save: () => Promise<boolean>,
    change: Partial<Student>,
    done: string,
  ) {
    if (saving) return
    setSaving(kind)
    setError(undefined)
    const saved = await save()
    setSaving(undefined)
    if (saved) {
      onChange(change)
      showToast(done)
    } else setError(`Не вдалося зберегти. ${connectionError}`)
  }

  const changeStatus = () => {
    const status = paused ? 'active' : 'paused'
    return run(
      'status',
      () => setStudentStatus(student.id, status),
      { status },
      paused ? 'Учень знову навчається' : 'Учня поставлено на паузу',
    )
  }
  const changeAccess = (is_active: boolean) => {
    setConfirming(false)
    return run(
      'access',
      () => setAccess(student.id, 'student', is_active),
      { is_active },
      is_active ? 'Доступ увімкнено' : 'Доступ вимкнено',
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          loading={saving === 'status'}
          onClick={() => void changeStatus()}
        >
          {paused ? 'Повернути' : 'Поставити на паузу'}
        </Button>
        <Button
          variant={student.is_active ? 'danger' : 'primary'}
          loading={saving === 'access'}
          onClick={() =>
            student.is_active ? setConfirming(true) : void changeAccess(true)
          }
        >
          {student.is_active ? 'Вимкнути доступ' : 'Увімкнути доступ'}
        </Button>
      </div>
      <FormMessage error={error} />
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Вимкнути доступ?"
        actions={
          <>
            <Button onClick={() => setConfirming(false)}>Скасувати</Button>
            <Button variant="danger" onClick={() => void changeAccess(false)}>
              Вимкнути доступ
            </Button>
          </>
        }
      >
        <p>
          {student.first_name} {student.last_name} одразу втратить доступ до
          кабінету. Уроки, роботи й оцінки лишаться. Доступ можна ввімкнути
          знову.
        </p>
      </Modal>
    </div>
  )
}
