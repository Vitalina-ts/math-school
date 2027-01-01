import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { Icon } from '../ui/Icon'
import { PageShell } from '../ui/PageShell'

const links = [
  { to: '/teach/games', text: 'Мої ігри', icon: 'games' },
  { to: '/teach/sets', text: 'Набори', icon: 'sets' },
] as const

/** Сторінка викладача. На телефоні меню внизу, а в редакторі його немає. */
export function TeachShell({
  tabs = false,
  children,
}: {
  tabs?: boolean
  children: ReactNode
}) {
  return (
    <>
      <PageShell
        nav={
          <nav aria-label="Меню" className="hidden gap-1 sm:flex">
            {links.map(({ to, text }) => (
              <NavLink
                key={to}
                to={to}
                className="grid min-h-11 place-items-center rounded-lg px-3.5 font-semibold outline-navy aria-[current=page]:bg-white"
              >
                {text}
              </NavLink>
            ))}
          </nav>
        }
      >
        {children}
        {tabs && <div className="h-16 sm:hidden" />}
      </PageShell>
      {tabs && (
        <nav
          aria-label="Меню"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-2 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:hidden"
        >
          {links.map(({ to, text, icon }) => (
            <NavLink
              key={to}
              to={to}
              className="grid min-h-16 content-center justify-items-center gap-1 border-t-3 border-transparent text-sm font-semibold text-dim aria-[current=page]:border-link aria-[current=page]:text-link"
            >
              <Icon name={icon} />
              {text}
            </NavLink>
          ))}
        </nav>
      )}
    </>
  )
}
