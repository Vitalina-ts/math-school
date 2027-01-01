import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** Дії, що не вмістилися на картці. Esc і натискання поза меню закривають. */
export function Menu({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-12 cursor-pointer place-items-center rounded-[9px] border-[1.5px] border-border bg-card text-ink"
      >
        <Icon name="dots" />
      </button>
      {open && (
        <div
          onClick={() => {
            // Пункт меню зникає, тож фокус лишаємо на кнопці.
            button.current?.focus()
            setOpen(false)
          }}
          className="absolute right-0 bottom-full z-10 mb-2 grid w-64 gap-1 rounded-[14px] border border-border bg-card p-2 shadow-lg"
        >
          {children}
        </div>
      )}
    </div>
  )
}

export const menuItemClass =
  'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[0.9375rem] font-semibold hover:bg-soft'
