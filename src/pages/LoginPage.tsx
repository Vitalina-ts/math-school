import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { FormMessage } from '../features/auth/FormMessage'
import { useAuth } from '../features/auth/authContext'
import { AuthLayout } from '../features/auth/AuthLayout'
import { afterSignIn } from '../features/auth/redirects'
import { SignOutButton } from '../features/auth/SignOutButton'

type Errors = { email?: string; password?: string; form?: string }

function LoginForm() {
  const { state, signIn } = useAuth()
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const blocked =
    state.status === 'blocked'
      ? 'Доступ вимкнено. Зверніться до школи.'
      : undefined

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Читаємо саму форму: деякі менеджери паролів заповнюють поля без подій.
    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))

    const found: Errors = {}
    if (!email.includes('@'))
      found.email = 'Введіть пошту, наприклад name@example.com'
    if (!password) found.password = 'Введіть пароль'
    setErrors(found)
    if (found.email || found.password) {
      const field = form.elements.namedItem(found.email ? 'email' : 'password')
      if (field instanceof HTMLElement) field.focus()
      return
    }

    setSending(true)
    const message = await signIn(email, password)
    setSending(false)
    if (message) setErrors({ form: message })
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-5"
    >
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
      <TextField
        label="Пароль"
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={errors.password}
      />
      <Link
        to="/forgot-password"
        className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
      >
        Забули пароль?
      </Link>
      <FormMessage error={errors.form ?? blocked} />
      <div className="grid">
        <Button type="submit" loading={sending || state.status === 'loading'}>
          Увійти
        </Button>
      </div>
      <p className="text-small text-dim">
        Немає акаунта? Його створює адміністратор школи.
      </p>
    </form>
  )
}

export function LoginPage() {
  const { state, retry } = useAuth()
  const [params] = useSearchParams()
  // Форму не ховаємо під час самого входу, лише поки перевіряємо збережений.
  const [checked, setChecked] = useState(state.status !== 'loading')
  if (!checked && state.status !== 'loading') setChecked(true)

  if (state.status === 'signedIn') {
    return <Navigate to={afterSignIn(state.role, params.get('next'))} replace />
  }

  function renderContent() {
    if (!checked) return <p role="status">Перевіряємо вхід…</p>
    if (state.status !== 'failed') return <LoginForm />
    return (
      <div role="alert" className="space-y-5">
        <p>Не вдалося відкрити кабінет. Перевірте інтернет.</p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={retry}>Спробувати ще раз</Button>
          <SignOutButton />
        </div>
      </div>
    )
  }

  return <AuthLayout title="Вхід у кабінет">{renderContent()}</AuthLayout>
}
