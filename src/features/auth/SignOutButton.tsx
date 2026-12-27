import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from './authContext'

export function SignOutButton() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const showToast = useToast()
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    const done = await signOut()
    setLoading(false)
    if (done) void navigate('/login', { replace: true })
    else showToast('Не вдалося вийти. Перевірте інтернет і спробуйте ще раз.')
  }

  return (
    <Button
      variant="outline"
      loading={loading}
      onClick={() => void handleClick()}
    >
      Вийти
    </Button>
  )
}
