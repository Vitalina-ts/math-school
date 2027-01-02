import { useContext, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from './Button'
import { PreviewContext } from './preview'
import { ThemeButton } from './ThemeButton'

/** Жовта смуга й вміст сторінки. Під час самої гри смуги немає. */
export function PageShell({
  narrow = false,
  nav,
  children,
}: {
  narrow?: boolean
  /** Меню викладача. Учень його не бачить. */
  nav?: ReactNode
  children: ReactNode
}) {
  const closePreview = useContext(PreviewContext)
  return (
    <>
      <header className="bg-yel text-navy">
        <div className="mx-auto flex min-h-14 max-w-[1200px] items-center justify-between gap-3 pr-1 pl-4 sm:min-h-16 sm:px-6 lg:px-8">
          {closePreview ? (
            <>
              <p className="font-semibold">
                Перегляд
                <span className="max-sm:sr-only">: так бачить учень</span>
              </p>
              <Button variant="outline" onClick={closePreview}>
                Закрити перегляд
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/"
                className="mr-auto inline-flex min-h-11 items-center font-heading text-lg font-bold outline-navy"
              >
                Math Studio
              </Link>
              {nav}
              <ThemeButton />
            </>
          )}
        </div>
        {!closePreview && (
          <p className="bg-soft px-4 py-1.5 text-center text-sm text-ink">
            <b>Тестова версія.</b> Без справжніх даних учнів. Ігри можуть
            зникнути.
          </p>
        )}
      </header>
      <main
        className={`mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${narrow ? 'max-w-3xl' : 'max-w-[1200px]'}`}
      >
        {children}
      </main>
    </>
  )
}
