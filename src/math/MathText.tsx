import { useEffect, useState } from 'react'
import { parseMath, readable } from './parseMath'

type Render = (latex: string) => string

// KaTeX важкий: завантажується, лише коли на екрані зʼявилася перша формула.
let ready: Render | undefined
let loading: Promise<Render> | undefined
const load = () =>
  (loading ??= import('./formula').then(
    ({ renderFormula }) => (ready = renderFormula),
    (error: unknown) => {
      loading = undefined
      throw error
    },
  ))

/** Текст, у якому можуть бути формули. Доки їх не видно, показує запис як є. */
export function MathText({ children }: { children: string }) {
  const parts = parseMath(children)
  const needed = parts.some(({ kind }) => kind === 'math')
  const [render, setRender] = useState<Render | undefined>(() => ready)

  useEffect(() => {
    if (!needed || render) return
    let active = true
    load().then(
      (loaded) => active && setRender(() => loaded),
      // Без інтернету лишається запис: {1/2} теж можна прочитати.
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [needed, render])

  if (!needed || !render) return children
  return (
    <>
      <span className="sr-only">{readable(children)}</span>
      <span aria-hidden="true">
        {parts.map(({ kind, value }, i) =>
          kind === 'text' ? (
            <span key={i} className="whitespace-pre-wrap">
              {value}
            </span>
          ) : (
            <span key={i} dangerouslySetInnerHTML={{ __html: render(value) }} />
          ),
        )}
      </span>
    </>
  )
}
