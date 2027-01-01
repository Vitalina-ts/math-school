import { useState } from 'react'
import type { Repository } from '../authoring/repository'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ErrorBox } from './EditorHeader'

/** Записи, які не читаються. Самі не стираємо: вирішує людина. */
export function Broken({
  keys,
  repository,
  onRemoved,
}: {
  keys: string[]
  repository: Repository
  onRemoved: (message: string) => void
}) {
  const [asking, setAsking] = useState(false)
  if (!keys.length) return
  async function remove() {
    for (const key of keys) await repository.removeBroken(key)
    setAsking(false)
    onRemoved('Пошкоджені записи видалено.')
  }
  return (
    <div className="mb-5">
      <ErrorBox>
        <p>
          Пошкоджених записів: {keys.length}. Прочитати їх не вдалося, решта
          ігор працює. Якщо маєте копію у файлі, відновіть її.
        </p>
        <div className="mt-3">
          <Button variant="danger" onClick={() => setAsking(true)}>
            Видалити пошкоджені
          </Button>
        </div>
      </ErrorBox>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title="Видалити пошкоджені записи?"
        actions={
          <>
            <Button variant="danger" onClick={() => void remove()}>
              Видалити
            </Button>
            <Button variant="outline" onClick={() => setAsking(false)}>
              Скасувати
            </Button>
          </>
        }
      >
        <p>Повернути їх не вийде.</p>
      </Modal>
    </div>
  )
}
