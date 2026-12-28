import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth, type Role } from './authContext'
import { guardCabinet } from './redirects'

/** Показує вміст лише людині з цією роллю. Самі дані захищає база. */
export function RequireRole({
  role,
  children,
}: {
  role: Role
  children: ReactNode
}) {
  const { state } = useAuth()
  const { pathname, search, hash } = useLocation()
  const access = guardCabinet(state, role, pathname + search + hash)

  if (access === 'open') return children
  if (access === 'loading') {
    return (
      <main className="grid min-h-dvh place-items-center bg-paper p-4">
        <p role="status">Завантаження…</p>
      </main>
    )
  }
  return <Navigate to={access.redirect} replace />
}
