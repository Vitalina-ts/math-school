import type { AuthState, Role } from './authContext'

export function cabinetPath(role: Role) {
  return `/${role}`
}

/** Сторінка входу, яка потім поверне на path. */
export function loginPath(path: string) {
  return `/login?next=${encodeURIComponent(path)}`
}

/**
 * Куди йти після входу. next приходить з адреси, його міг підставити будь-хто,
 * тому приймаємо лише сторінки власного кабінету на цьому сайті.
 */
export function afterSignIn(role: Role, next: string | null) {
  const home = cabinetPath(role)
  const site = 'https://this-site.invalid'
  if (!next || !URL.canParse(next, site)) return home

  const url = new URL(next, site)
  const isOwnCabinet =
    url.origin === site &&
    (url.pathname === home || url.pathname.startsWith(`${home}/`))
  return isOwnCabinet ? url.pathname + url.search + url.hash : home
}

/** Що показати за адресою path у кабінеті ролі role. */
export function guardCabinet(
  state: AuthState,
  role: Role,
  path: string,
): 'open' | 'loading' | { redirect: string } {
  if (state.status === 'loading') return 'loading'
  if (state.status !== 'signedIn') return { redirect: loginPath(path) }
  if (state.role !== role) return { redirect: cabinetPath(state.role) }
  return 'open'
}
