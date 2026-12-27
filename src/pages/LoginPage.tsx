import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { useAuth } from '../features/auth/authContext'
import { SignOutButton } from '../features/auth/SignOutButton'
import { cabinetPath } from '../features/cabinet/cabinets'

type Errors = { email?: string; password?: string; form?: string }

function LoginForm() {
  const { state, signIn } = useAuth()
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)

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
      <div role="alert">
        {errors.form && (
          <p className="text-label font-medium text-redt">{errors.form}</p>
        )}
      </div>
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

function Notice({
  children,
  action,
}: {
  children: ReactNode
  action: ReactNode
}) {
  return (
    <div role="alert" className="space-y-5">
      <p>{children}</p>
      <div className="flex flex-wrap gap-3">{action}</div>
    </div>
  )
}

export function LoginPage() {
  const { state, retry } = useAuth()
  // Форму не ховаємо під час самого входу, лише поки перевіряємо збережений.
  const [checked, setChecked] = useState(state.status !== 'loading')
  if (!checked && state.status !== 'loading') setChecked(true)

  if (state.status === 'signedIn') {
    return <Navigate to={cabinetPath(state.role)} replace />
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-4 py-8">
      <div className="w-full max-w-md rounded-14 bg-white p-6 sm:p-8">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center font-heading text-h3"
        >
          Math School
        </Link>
        <h1 className="mt-4 mb-6 font-heading text-h2">Вхід у кабінет</h1>
        {!checked && <p role="status">Перевіряємо вхід…</p>}
        {checked && state.status === 'blocked' && (
          <Notice action={<SignOutButton />}>
            Доступ до кабінету вимкнено. Зверніться до адміністратора школи.
          </Notice>
        )}
        {checked && state.status === 'failed' && (
          <Notice
            action={
              <>
                <Button onClick={retry}>Спробувати ще раз</Button>
                <SignOutButton />
              </>
            }
          >
            Не вдалося відкрити кабінет. Перевірте інтернет.
          </Notice>
        )}
        {checked &&
          (state.status === 'signedOut' || state.status === 'loading') && (
            <LoginForm />
          )}
      </div>
    </main>
  )
}
