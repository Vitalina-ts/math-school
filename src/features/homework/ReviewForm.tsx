import { useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextArea, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { FormMessage } from '../auth/FormMessage'
import { parseScore } from './score'
import { reviewWork, type Review } from './teacherReviews'

type Props = {
  workId: string
  attemptId: string
  onSaved: (review: Review) => void
  /** Роботу тим часом змінили: сторінка має завантажити її знову. */
  onOutdated: () => void
}

export function ReviewForm({ workId, attemptId, onSaved, onOutdated }: Props) {
  const [score, setScore] = useState('')
  const [comment, setComment] = useState('')
  const [errors, setErrors] = useState<{ score?: string; comment?: string }>({})
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState<Review['result']>()
  // Одразу, не чекаючи перемальовування: від подвійного натискання.
  const busy = useRef(false)
  const blocker = useUnsavedChanges(
    score.trim() !== '' || comment.trim() !== '',
  )

  async function save(result: Review['result']) {
    if (busy.current) return
    setError(undefined)
    let review: Review
    if (result === 'reviewed') {
      const value = parseScore(score)
      if (value === null)
        return setErrors({ score: 'Введіть ціле число від 0 до 100.' })
      review = { result, score: value, comment: comment.trim() }
    } else {
      if (!comment.trim())
        return setErrors({ comment: 'Напишіть, що треба виправити.' })
      review = { result, score: null, comment: comment.trim() }
    }
    setErrors({})
    busy.current = true
    setSaving(result)
    const problem = await reviewWork(workId, attemptId, review)
    busy.current = false
    setSaving(undefined)
    if (!problem) return onSaved(review)
    setError(problem.message)
    if (problem.outdated) onOutdated()
  }

  return (
    <div className="grid gap-4">
      <TextField
        label="Оцінка, від 0 до 100"
        inputMode="numeric"
        autoComplete="off"
        value={score}
        error={errors.score}
        disabled={!!saving}
        onChange={(event) => setScore(event.currentTarget.value)}
      />
      <TextArea
        label="Коментар"
        hint="До оцінки — за бажанням. Щоб повернути роботу — обовʼязково."
        value={comment}
        error={errors.comment}
        disabled={!!saving}
        onChange={(event) => setComment(event.currentTarget.value)}
      />
      <FormMessage error={error} />
      <div className="flex flex-wrap gap-3">
        <Button
          loading={saving === 'reviewed'}
          disabled={saving === 'returned'}
          onClick={() => void save('reviewed')}
        >
          Зберегти оцінку
        </Button>
        <Button
          variant="outline"
          loading={saving === 'returned'}
          disabled={saving === 'reviewed'}
          onClick={() => void save('returned')}
        >
          Повернути
        </Button>
      </div>
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Оцінку не збережено"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Вийти без збереження
            </Button>
          </>
        }
      >
        <p>Якщо вийти зараз, введені оцінка й коментар зникнуть.</p>
      </Modal>
    </div>
  )
}
