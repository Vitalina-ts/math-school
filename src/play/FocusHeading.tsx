import { useEffect, useRef, type ReactNode } from 'react'

/** Екран змінився, тож фокус переходить на його заголовок. */
export function FocusHeading({
  focus = true,
  className,
  children,
}: {
  focus?: boolean
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <h1 ref={ref} tabIndex={-1} className={`outline-none ${className ?? ''}`}>
      {children}
    </h1>
  )
}
