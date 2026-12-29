import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { SignOutButton } from '../auth/SignOutButton'
import { UnreadContext, useUnreadCount } from '../notifications/notifications'
import type { Cabinet } from './cabinets'

const styles = {
  side: {
    page: 'md:flex',
    header:
      'md:sticky md:top-0 md:h-dvh md:w-64 md:shrink-0 md:overflow-y-auto md:border-r-2 md:border-b-0',
    bar: 'md:flex-col md:items-stretch md:p-4',
    nav: 'md:block',
    signOut: '',
    list: 'md:flex-col',
    link: '',
  },
  top: {
    page: '',
    header: '',
    bar: 'md:mx-auto md:max-w-6xl md:px-8',
    nav: 'md:flex md:items-center',
    signOut: 'md:mt-0 md:ml-4',
    list: 'md:flex-row md:flex-wrap',
    link: 'md:px-2.5 lg:px-4',
  },
}

export function CabinetLayout({
  cabinet,
  news = {},
}: {
  cabinet: Cabinet
  /** Скільки нового в розділі. Ключ — path розділу. */
  news?: Record<string, number>
}) {
  const location = useLocation()
  const unread = useUnreadCount(location.pathname)
  const counts: Record<string, number> = {
    ...news,
    notifications: unread.count,
  }
  const menuId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [lastKey, setLastKey] = useState(location.key)

  // Будь-який перехід, зокрема кнопкою «Назад», закриває меню.
  if (location.key !== lastKey) {
    setLastKey(location.key)
    setOpen(false)
  }

  const style = styles[cabinet.menu]

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    setOpen(false)
    toggleRef.current?.focus()
  }

  return (
    <div className={`min-h-dvh bg-paper ${style.page}`}>
      <header
        onKeyDown={handleKeyDown}
        className={`border-b-2 border-line bg-white ${style.header}`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 ${style.bar}`}
        >
          <Link to={cabinet.path} className="rounded-10 py-1.5">
            <span className="block font-heading text-h3">Math School</span>
            <span className="block text-label text-dim">{cabinet.name}</span>
          </Link>
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen(!open)}
            className="flex min-h-12 cursor-pointer items-center gap-2 rounded-10 bg-tab px-4 text-label font-bold md:hidden"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6 stroke-current stroke-2"
            >
              <path
                d={open ? 'm6 6 12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'}
                strokeLinecap="round"
              />
            </svg>
            Меню
          </button>
          <nav
            id={menuId}
            aria-label="Меню кабінету"
            className={`w-full pb-2 md:w-auto md:pb-0 ${style.nav} ${open ? '' : 'hidden'}`}
          >
            <ul className={`flex flex-col gap-1 ${style.list}`}>
              {cabinet.sections.map((section) => (
                <li key={section.path}>
                  <NavLink
                    to={
                      section.path
                        ? `${cabinet.path}/${section.path}`
                        : cabinet.path
                    }
                    end={section.path === ''}
                    className={`flex min-h-12 items-center gap-2 rounded-10 px-4 text-label font-medium hover:bg-tab aria-[current=page]:bg-ink aria-[current=page]:font-bold aria-[current=page]:text-white ${style.link}`}
                  >
                    {section.label}
                    {counts[section.path] > 0 && (
                      <span className="ml-auto rounded-7 bg-yel px-2.5 py-0.75 text-badge text-ink">
                        {counts[section.path]}
                        <span className="sr-only"> нових</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className={`mt-4 ${style.signOut}`}>
              <SignOutButton />
            </div>
          </nav>
        </div>
      </header>
      <main
        className={`min-w-0 flex-1 px-4 py-8 md:px-8 ${cabinet.menu === 'top' ? 'mx-auto max-w-6xl' : ''}`}
      >
        <UnreadContext value={unread.refresh}>
          <Outlet />
        </UnreadContext>
      </main>
    </div>
  )
}
