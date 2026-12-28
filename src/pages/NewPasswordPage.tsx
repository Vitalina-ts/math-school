import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../features/auth/authContext'
import { AuthLayout } from '../features/auth/AuthLayout'
import { FormMessage } from '../features/auth/FormMessage'
import {
  openPasswordLink,
  readPasswordLink,
  saveNewPassword,
  type PasswordLink,
} from '../features/auth/passwordReset'

const MIN_LENGTH = 8

type Errors = { password?: string; repeat?: string; form?: string }

function ExpiredLink() {
  return (
    <div role="alert" className="space-y-5">
      <p>
        Це посилання вже не діє. Воно працює одну годину й лише один раз.
        Надішліть собі нове й відкрийте найновіший лист.
      </p>
      <Link
        to="/forgot-password"
        className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        Надіслати нове посилання
      </Link>
    </div>
  )
}

function NewPasswordForm({ link }: { link: PasswordLink }) {
  const { state } = useAuth()
  const showToast = useToast()
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState<
    'start' | 'expired' | 'opened' | 'saved'
  >('start')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const password = String(data.get('password'))

    const found: Errors = {}
    if (password.length < MIN_LENGTH)
      found.password = `Потрібно щонайменше ${MIN_LENGTH} символів`
    else if (password !== data.get('repeat'))
      found.repeat = 'Паролі не збігаються'
    setErrors(found)
    if (found.password || found.repeat) {
      const field = form.elements.namedItem(
        found.password ? 'password' : 'repeat',
      )
      if (field instanceof HTMLElement) field.focus()
      return
    }

    setSending(true)
    const message = await save(password)
    setSending(false)
    if (message) setErrors({ form: message })
  }

  async function save(password: string) {
    // Посилання одноразове, тому відкриваємо його лише разом із паролем:
    // інакше його витратила б поштова програма, яка перевіряє адреси.
    if (progress === 'start') {
      const { expired, error } = await openPasswordLink(link)
      if (expired) setProgress('expired')
      if (expired || error) return error
      setProgress('opened')
    }
    const error = await saveNewPassword(password)
    if (error) return error
    showToast('Новий пароль збережено')
    setProgress('saved')
    return null
  }

  if (progress === 'expired') return <ExpiredLink />
  // Доступ вимкнено: причину пояснить сторінка входу.
  if (progress !== 'start' && state.status === 'blocked')
    return <Navigate to="/login" replace />
  // Сторінка входу сама відкриє кабінет за роллю.
  if (progress === 'saved') return <Navigate to="/login" replace />

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-5"
    >
      <TextField
        label="Новий пароль"
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={`Щонайменше ${MIN_LENGTH} символів`}
        error={errors.password}
      />
      <TextField
        label="Повторіть пароль"
        id="repeat"
        name="repeat"
        type="password"
        autoComplete="new-password"
        required
        error={errors.repeat}
      />
      <FormMessage error={errors.form} />
      <div className="grid">
        <Button type="submit" loading={sending}>
          Зберегти пароль
        </Button>
      </div>
    </form>
  )
}

/** Сюди ведуть листи: відновлення пароля, а згодом і запрошення. */
export function NewPasswordPage() {
  const link = readPasswordLink(useLocation().hash)
  return (
    <AuthLayout title="Новий пароль">
      {link ? (
        <NewPasswordForm key={link.tokenHash} link={link} />
      ) : (
        <ExpiredLink />
      )}
    </AuthLayout>
  )
}
