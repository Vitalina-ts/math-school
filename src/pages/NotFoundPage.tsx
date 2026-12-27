import { Link } from 'react-router'

export function NotFoundPage({ homePath = '/' }: { homePath?: string }) {
  return (
    <>
      <h1 className="font-heading text-h2">Сторінку не знайдено</h1>
      <p className="mt-4">Можливо, адреса змінилася або в ній є помилка.</p>
      <Link
        to={homePath}
        className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
      >
        Повернутися на головну
      </Link>
    </>
  )
}
