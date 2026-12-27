import { createContext, useContext } from 'react'

export type Role = 'admin' | 'teacher' | 'student'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; role: Role }
  /** Пароль правильний, але профілю немає або доступ вимкнено. */
  | { status: 'blocked' }
  /** Вхід збережено, але роль не вдалося завантажити. */
  | { status: 'failed' }

export type Auth = {
  state: AuthState
  /** Повертає текст помилки або null, якщо вхід вдався. */
  signIn: (email: string, password: string) => Promise<string | null>
  /** Повертає false, якщо вийти не вдалося. */
  signOut: () => Promise<boolean>
  retry: () => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}
