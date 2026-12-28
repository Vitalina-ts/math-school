import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { hasUnsavedChanges } from '../../lib/unsavedChanges'
import { useAuth } from './authContext'

export function SignOutButton() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const showToast = useToast()
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(false)

  async function leave() {
    setAsking(false)
    setLoading(true)
    const done = await signOut()
    setLoading(false)
    if (done) void navigate('/login', { replace: true })
    else showToast('Не вдалося вийти. Перевірте інтернет і спробуйте ще раз.')
  }

  return (
    <>
      <Button
        variant="outline"
        loading={loading}
        onClick={() => (hasUnsavedChanges() ? setAsking(true) : void leave())}
      >
        Вийти
      </Button>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title="Є незбережені зміни"
        actions={
          <>
            <Button onClick={() => setAsking(false)}>Залишитися</Button>
            <Button variant="danger" onClick={() => void leave()}>
              Вийти без збереження
            </Button>
          </>
        }
      >
        <p>Якщо вийти зараз, зміни зникнуть.</p>
      </Modal>
    </>
  )
}
