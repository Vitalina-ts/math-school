import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { when } from './time'

type Props = {
  title: string
  back: { to: string; text: string }
  updatedAt: string
  dirty: boolean
  kept?: 'yes' | 'failed'
  failure: string
  onSave: () => void
  onPreview?: () => void
  /** Чого бракує, щоб переглянути чи запустити. */
  notice?: ReactNode
}

function status({ dirty, kept, updatedAt }: Props) {
  if (!dirty)
    return updatedAt ? `Збережено: ${when(updatedAt)}` : 'Ще не збережено'
  if (kept === 'yes')
    return 'Незбережені зміни. Чернетку записано в цьому браузері'
  if (kept === 'failed')
    return 'Незбережені зміни. Чернетку записати не вдалося'
  return 'Незбережені зміни'
}

export function EditorHeader(props: Props) {
  const { title, back, failure, onSave, onPreview, notice } = props
  return (
    <header className="mb-5 grid gap-4">
      <Link
        to={back.to}
        className="-my-2 inline-flex min-h-11 items-center gap-1.5 justify-self-start font-semibold text-link"
      >
        <Icon name="back" />
        {back.text}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-tight wrap-anywhere sm:text-3xl">
            {title}
          </h1>
          <p role="status" className="mt-1 text-sm text-dim">
            {status(props)}
          </p>
        </div>
        <div className="grid w-full auto-cols-fr grid-flow-col gap-2.5 sm:w-auto">
          {onPreview && (
            <Button variant="outline" data-field="preview" onClick={onPreview}>
              Переглянути
            </Button>
          )}
          <Button onClick={onSave}>Зберегти</Button>
        </div>
      </div>
      <div role="alert" className="empty:hidden">
        {failure ? <ErrorBox>{failure}</ErrorBox> : notice}
      </div>
    </header>
  )
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-[14px] bg-bad-soft p-4 text-bad">
      <span className="mt-0.5">
        <Icon name="warn" />
      </span>
      <div>{children}</div>
    </div>
  )
}
