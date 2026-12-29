import { Component, type ReactNode } from 'react'
import { Button } from '../components/ui/Button'

/**
 * Замість білого екрана, коли сторінка зламалася. Причину людині не показуємо.
 * Звичайне посилання, а не Link: сайт має завантажитися заново.
 */
export function ErrorPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-4 py-8">
      <div role="alert" className="w-full max-w-lg">
        <h1 className="font-heading text-h2">Сторінка не відкрилася</h1>
        <p className="mt-4">
          Сталася помилка на сайті. Перевірте інтернет і оновіть сторінку. Якщо
          не допомогло, поверніться на головну.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button onClick={() => window.location.reload()}>
            Оновити сторінку
          </Button>
          <a
            href="/"
            className="inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4"
          >
            На головну
          </a>
        </div>
      </div>
    </main>
  )
}

/** Для помилок поза сторінками: у вході, повідомленнях, самому роутері. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <ErrorPage /> : this.props.children
  }
}
