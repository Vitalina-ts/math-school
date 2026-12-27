/** Тимчасова сторінка розділу, доки немає справжньої. */
export function SectionPage({ title }: { title: string }) {
  return (
    <>
      <h1 className="font-heading text-h2">{title}</h1>
      <p className="mt-4 text-dim">Цей розділ ще в роботі.</p>
    </>
  )
}
