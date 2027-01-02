import { useEffect, useId, useReducer, useRef, type ReactNode } from 'react'

type ModalProps = {
  open: boolean
  /** Esc або натискання поза вікном. */
  onClose: () => void
  title: string
  children: ReactNode
  actions: ReactNode
}

/** Нативний dialog сам утримує фокус і повертає його після закриття. */
export function Modal({ open, onClose, title, children, actions }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [, check] = useReducer((times: number) => times + 1, 0)

  // Без залежностей: якщо браузер сам закрив вікно, стан сторінки головніший.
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
        if (!event.cancelable) return
        event.preventDefault()
        onClose()
      }}
      onClose={(event) => {
        // Подія запізнюється: вікно могли вже відкрити знову.
        if (!open || event.currentTarget.open) return
        onClose()
        // Друге Esc Chrome не дає скасувати. Сторінка проти — вікно вертається.
        check()
      }}
      onMouseDown={(event) => {
        // Друга половина подвійного натискання: вікно щойно змінило розмір.
        if (event.detail > 1) return
        if (event.target === event.currentTarget) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-[14px] border border-line bg-card text-ink backdrop:bg-navy/70"
    >
      <div className="p-6">
        <h2 id={titleId} className="text-xl">
          {title}
        </h2>
        <div className="mt-3">{children}</div>
        <div className="mt-6 flex flex-wrap gap-3">{actions}</div>
      </div>
    </dialog>
  )
}
