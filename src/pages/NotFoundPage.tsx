import { Link } from 'react-router'
import { buttonClass } from '../ui/buttonStyles'
import { Message } from './Message'

export function NotFoundPage() {
  return (
    <Message title="Такої сторінки немає">
      <p>Перевірте адресу або поверніться на головну.</p>
      <Link to="/" className={buttonClass()}>
        На головну
      </Link>
    </Message>
  )
}
