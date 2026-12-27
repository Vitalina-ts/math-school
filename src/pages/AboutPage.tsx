export function AboutPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Про проєкт</h1>
      <p className="mt-4">Math School — освітня платформа з математики.</p>
      <p className="mt-4 text-sm text-slate-500">
        Середовище: {import.meta.env.VITE_APP_ENV ?? 'local'}
      </p>
    </>
  )
}
