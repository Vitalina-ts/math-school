import { Link, Outlet } from 'react-router'

export function Layout() {
  return (
    <div className="mx-auto max-w-3xl px-6">
      <header className="border-b border-slate-200 py-4">
        <nav aria-label="Основна навігація" className="flex flex-wrap gap-4">
          <Link to="/" className="underline underline-offset-4">
            Головна
          </Link>
          <Link to="/about" className="underline underline-offset-4">
            Про проєкт
          </Link>
        </nav>
      </header>
      <main className="py-8">
        <Outlet />
      </main>
    </div>
  )
}
