import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { connectionError, setAccess, type Teacher } from '../accounts/accounts'
import { plural } from '../accounts/accountText'
import { ResendButton } from '../accounts/ResendButton'
import { FormMessage } from '../auth/FormMessage'

type Props = {
  teacher: Teacher
  /** Свіжі дані викладача. null — не вдалося завантажити. */
  reload: () => Promise<Teacher | null>
}

/** Доступ і повторне запрошення: на картці викладача й на його сторінці. */
export function TeacherAccess({ teacher, reload }: Props) {
  const showToast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const name = `${teacher.first_name} ${teacher.last_name}`

  async function change(isActive: boolean) {
    setConfirming(false)
    setSaving(true)
    setError(undefined)
    const saved = await setAccess(teacher.id, 'teacher', isActive)
    if (saved) {
      showToast(`${name}: доступ ${isActive ? 'увімкнено' : 'вимкнено'}`)
      await reload()
    } else setError(`Не вдалося змінити доступ. ${connectionError}`)
    setSaving(false)
  }

  async function handleDisable() {
    setSaving(true)
    setError(undefined)
    // Учнів могли додати, доки сторінка була відкрита.
    const fresh = await reload()
    setSaving(false)
    if (!fresh) setError(`Не вдалося перевірити учнів. ${connectionError}`)
    else if (fresh.student_count > 0 || fresh.group_names.length > 0) {
      setConfirming(true)
    } else await change(false)
  }

  return (
    <>
      <div className="flex flex-wrap items-start gap-3">
        {teacher.is_pending && teacher.is_active && (
          <ResendButton
            id={teacher.id}
            email={teacher.email}
            onOutdated={() => void reload()}
          />
        )}
        <Button
          variant={teacher.is_active ? 'danger' : 'primary'}
          loading={saving}
          onClick={() =>
            void (teacher.is_active ? handleDisable() : change(true))
          }
        >
          {teacher.is_active ? 'Вимкнути доступ' : 'Увімкнути доступ'}
        </Button>
      </div>
      {error && (
        <div className="mt-3">
          <FormMessage error={error} />
        </div>
      )}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Вимкнути доступ?"
        actions={
          <>
            <Button onClick={() => setConfirming(false)}>Скасувати</Button>
            <Button variant="danger" onClick={() => void change(false)}>
              Вимкнути доступ
            </Button>
          </>
        }
      >
        <p>
          {name}:{' '}
          <strong>
            {plural(teacher.student_count, 'учень', 'учні', 'учнів')},{' '}
            {plural(teacher.group_names.length, 'група', 'групи', 'груп')}
          </strong>
          .
        </p>
        <p className="mt-3">
          Після вимкнення викладач одразу перестане бачити їхні дані. Учні,
          групи й уроки лишаться за ним, доки ви не призначите іншого викладача.
        </p>
      </Modal>
    </>
  )
}
