import { useEffect, useId, useRef, type ReactNode } from 'react'
import { CloseButton } from './CloseButton'

type ModalProps = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Кнопки внизу вікна. */
  actions?: ReactNode
}

/** Нативний dialog сам утримує фокус, закривається через Esc і повертає фокус. */
export function Modal({ open, onClose, title, children, actions }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // Без залежностей: якщо браузер сам закрив вікно, а сторінка його лишила
  // (запитує про незбережене), воно має відкритися знову.
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open === open) return
    if (open) dialog.showModal()
    else dialog.close()
  })

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc: закриває сторінка, щоб могла спершу запитати. Іноді браузер цього
        // не дозволяє й закриває сам: тоді спрацює onClose нижче.
        if (event.target !== event.currentTarget || !event.cancelable) return
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        if (open) onClose()
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-14 bg-white text-ink backdrop:bg-ink/60"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="pt-2.5 font-heading text-h3">
            {title}
          </h2>
          <CloseButton label="Закрити вікно" onClick={onClose} />
        </div>
        <div className="mt-4">{children}</div>
        {actions && <div className="mt-6 flex flex-wrap gap-3">{actions}</div>}
      </div>
    </dialog>
  )
}
