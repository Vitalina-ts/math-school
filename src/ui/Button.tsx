import type { ComponentProps } from 'react'
import { buttonClass, type ButtonVariant } from './buttonStyles'

type ButtonProps = Omit<ComponentProps<'button'>, 'className'> & {
  variant?: ButtonVariant
}

export function Button({
  variant,
  type = 'button',
  onClick,
  onKeyDown,
  ...props
}: ButtonProps) {
  const danger = variant === 'danger'
  return (
    <button
      {...props}
      type={type}
      className={buttonClass(variant)}
      onClick={(event) => {
        // Згода — окреме натискання, а не друга половина подвійного.
        if (!danger || event.detail < 2) onClick?.(event)
      }}
      onKeyDown={(event) => {
        if (danger && event.repeat) event.preventDefault()
        onKeyDown?.(event)
      }}
    />
  )
}
