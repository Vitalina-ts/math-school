import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { AuthLayout } from '../features/auth/AuthLayout'
import { FormMessage } from '../features/auth/FormMessage'
import { requestPasswordReset } from '../features/auth/passwordReset'

export function ForgotPasswordPage() {
  const [errors, setErrors] = useState<{ email?: string; form?: string }>({})
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const email = String(new FormData(form).get('email')).trim()
    setSent(false)
    if (!email.includes('@')) {
      setErrors({ email: 'Введіть пошту, наприклад name@example.com' })
      const field = form.elements.namedItem('email')
      if (field instanceof HTMLElement) field.focus()
      return
    }

    setErrors({})
    setSending(true)
    const message = await requestPasswordReset(email)
    setSending(false)
    if (message) setErrors({ form: message })
    else setSent(true)
  }

  return (
    <AuthLayout title="Відновлення доступу">
      <form
        method="post"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5"
      >
        <p>
          Вкажіть пошту акаунта. Ми надішлемо посилання, щоб задати новий
          пароль.
        </p>
        <TextField
          label="Пошта"
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          placeholder="name@example.com"
          spellCheck={false}
          required
          error={errors.email}
        />
        <FormMessage error={errors.form} />
        <div role="status">
          {sent && (
            <p className="rounded-14 bg-mint p-5">
              Якщо така пошта є в школі, ми надіслали на неї лист. Посилання діє
              одну годину. Листа немає? Перевірте «Спам» або спробуйте ще раз за
              кілька хвилин.
            </p>
          )}
        </div>
        <div className="grid">
          <Button type="submit" loading={sending}>
            Надіслати посилання
          </Button>
        </div>
      </form>
      <div className="mt-5 rounded-14 bg-paper p-5">
        <p className="font-bold">Немає доступу до пошти?</p>
        <p className="mt-2">Напишіть адміністратору: [Telegram або телефон].</p>
      </div>
      <Link
        to="/login"
        className="mt-5 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        ← Повернутися до входу
      </Link>
    </AuthLayout>
  )
}
