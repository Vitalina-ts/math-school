import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Довга формула прокручується у своєму блоці, а сторінка — ні. Коли є що
 * прокручувати, блок стає доступним із клавіатури.
 */
export function ScrollBox({
  className = '',
  children,
}: {
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const update = () => {
      if (
        box.scrollWidth > box.clientWidth + 1 ||
        box.scrollHeight > box.clientHeight + 1
      )
        box.tabIndex = 0
      else box.removeAttribute('tabindex')
    }
    update()
    const size = new ResizeObserver(update)
    size.observe(box)
    const content = new MutationObserver(update)
    content.observe(box, { childList: true, subtree: true })
    return () => {
      size.disconnect()
      content.disconnect()
    }
  }, [])
  return (
    <span
      ref={ref}
      className={`block max-w-full overflow-auto [&_.base]:my-[0.35em] ${className}`}
    >
      {children}
    </span>
  )
}
