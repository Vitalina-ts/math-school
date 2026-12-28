/** Загальна помилка форми. Блок є завжди, щоб її озвучив зчитувач екрана. */
export function FormMessage({ error }: { error?: string }) {
  return (
    <div role="alert">
      {error && <p className="text-label font-medium text-redt">{error}</p>}
    </div>
  )
}
