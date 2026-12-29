import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { home } from '../../content/home'

const linkClass =
  'flex min-h-12 items-center rounded-10 px-3 md:min-w-11 md:justify-center md:px-0'

export function HomeHeader({ hasContacts }: { hasContacts: boolean }) {
  const menuId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  // Посилання на секцію, якої на сторінці немає, нікуди б не вело.
  const links = Object.entries(home.menu).filter(
    ([id]) => id !== 'kontakty' || hasContacts,
  )

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    setOpen(false)
    toggleRef.current?.focus()
  }

  return (
    <header className="relative z-10 bg-white" onKeyDown={handleKeyDown}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-x-6 px-4 py-4 md:px-10">
        <Link
          to="/"
          className="flex min-h-12 items-center rounded-10 font-heading text-h3"
        >
          {home.schoolName}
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
          {home.menuButton}
        </button>
        {/* На телефоні меню лежить поверх сторінки: вона не зсувається, і
            прокручування потрапляє точно в секцію. */}
        <nav
          id={menuId}
          aria-label="Головне меню"
          className={`absolute inset-x-0 top-full border-b-2 border-line bg-white px-4 pb-4 md:static md:block md:border-0 md:p-0 ${open ? '' : 'hidden'}`}
        >
          <ul className="flex flex-col gap-1 md:flex-row md:items-center md:gap-5.5">
            {links.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  onClick={() => setOpen(false)}
                  className={`${linkClass} hover:underline hover:underline-offset-4`}
                >
                  {label}
                </a>
              </li>
            ))}
            <li>
              <Link
                to="/login"
                className="flex min-h-12 items-center justify-center rounded-10 border-2 border-ink px-5 font-medium hover:bg-tab"
              >
                {home.signIn}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
