import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { FormMessage } from '../auth/FormMessage'
import { resendInvite } from './accounts'

export function ResendButton({
  id,
  email,
  onOutdated,
}: {
  id: string
  email: string
  /** Запрошення вже активували або доступ вимкнули: оновити дані. */
  onOutdated: () => void
}) {
  const showToast = useToast()
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string>()

  async function handleClick() {
    setSending(true)
    setError(undefined)
    const { ok, message, outdated } = await resendInvite(id)
    setSending(false)
    if (ok) showToast(`Новий лист надіслано на ${email}`)
    else if (outdated && message) {
      // Кнопка зникне разом зі старими даними, тож пояснення — у сповіщенні.
      showToast(message)
      onOutdated()
    } else setError(message)
  }

  return (
    <div className="space-y-3">
      <Button
        variant="outline"
        loading={sending}
        onClick={() => void handleClick()}
      >
        Надіслати ще раз
      </Button>
      {error && <FormMessage error={error} />}
    </div>
  )
}
