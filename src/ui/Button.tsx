import type { ComponentProps } from 'react'
import { buttonClass, type ButtonVariant } from './buttonStyles'

type ButtonProps = Omit<ComponentProps<'button'>, 'className'> & {
  variant?: ButtonVariant
}

export function Button({ variant, type = 'button', ...props }: ButtonProps) {
  return <button {...props} type={type} className={buttonClass(variant)} />
}
