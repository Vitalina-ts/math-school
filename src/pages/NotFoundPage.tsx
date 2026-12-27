import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Сторінку не знайдено</h1>
      <Link to="/" className="mt-4 inline-block underline underline-offset-4">
        Повернутися на головну
      </Link>
    </>
  )
}
