import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { AuthContext, type AuthState, type Role } from './authContext'
import { signInErrorMessage } from './signInError'

type LoadedProfile = { userId: string; role: Role | null; failed: boolean }

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined — ще не знаємо, чи є збережений вхід.
  const [userId, setUserId] = useState<string | null | undefined>(
    supabase ? undefined : null,
  )
  const [profile, setProfile] = useState<LoadedProfile | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Кого щойно вивели, бо доступ вимкнено: памʼятаємо, щоб пояснити чому.
  const [disabledId, setDisabledId] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    // Запити до Supabase всередині цього обробника блокують клієнт,
    // тому роль завантажує окремий ефект.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null)
      if (!session) setProfile(null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !userId) return
    const { auth } = supabase
    let current = true
    void supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle<{ role: Role }>()
      .then(({ data, error }) => {
        if (!current) return
        setProfile({ userId, role: data?.role ?? null, failed: error !== null })
        // База не віддає профіль вимкненого акаунта.
        if (!data && !error) {
          setDisabledId(userId)
          void auth.signOut({ scope: 'local' })
        }
      })
    return () => {
      current = false
    }
  }, [userId, attempt])

  function getState(): AuthState {
    if (userId === undefined) return { status: 'loading' }
    if (disabledId && (userId === null || userId === disabledId)) {
      return { status: 'blocked' }
    }
    if (userId === null) return { status: 'signedOut' }
    if (profile?.userId !== userId) return { status: 'loading' }
    if (profile.failed) return { status: 'failed' }
    if (!profile.role) return { status: 'blocked' }
    return { status: 'signedIn', role: profile.role }
  }

  async function signIn(email: string, password: string) {
    if (!supabase)
      return 'Вхід ще не налаштовано. Зверніться до адміністратора.'
    setDisabledId(null)
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    return error ? signInErrorMessage(error.status) : null
  }

  async function signOut() {
    if (!supabase) return true
    // local: вихід на цьому пристрої не завершує вхід на інших.
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    return !error
  }

  function retry() {
    setProfile(null)
    setAttempt((value) => value + 1)
  }

  return (
    <AuthContext value={{ state: getState(), signIn, signOut, retry }}>
      {children}
    </AuthContext>
  )
}
