export function AboutPage() {
  return (
    <>
      <h1 className="font-heading text-h2 sm:text-h1">Про проєкт</h1>
      <p className="mt-4">Math School — освітня платформа з математики.</p>
      <p className="mt-4 text-small text-dim">
        Середовище: {import.meta.env.VITE_APP_ENV ?? 'local'}
      </p>
    </>
  )
}
