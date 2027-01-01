import { Button } from '../ui/Button'
import { Message } from './Message'

/** Замість білого екрана, коли сторінка зламалася чи не довантажилася. */
export function ErrorPage() {
  return (
    <Message title="Сторінка не відкрилася">
      <p role="alert">Перевірте інтернет і оновіть сторінку.</p>
      <Button onClick={() => location.reload()}>Оновити сторінку</Button>
    </Message>
  )
}
