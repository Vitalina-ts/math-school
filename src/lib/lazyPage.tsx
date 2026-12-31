import { lazy, Suspense, type ComponentType } from 'react'

/**
 * Сторінка, код якої завантажується лише тоді, коли її відкрили. Кожен виклик
 * дає окремий компонент, тож під час переходу видно «Завантаження…», а не
 * попередню сторінку. Якщо код не завантажився, роутер покаже ErrorPage.
 */
export function lazyPage<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
): ComponentType<Props> {
  const Page = lazy(async () => ({ default: await load() }))

  return function LazyPage(props: Props) {
    return (
      <Suspense
        fallback={
          <div className="grid min-h-dvh place-items-center bg-paper p-4">
            <p role="status">Завантаження…</p>
          </div>
        }
      >
        <Page {...props} />
      </Suspense>
    )
  }
}
