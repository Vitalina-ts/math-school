import { Button } from '../../components/ui/Button'
import type { Lesson } from '../lessons/lessons'
import { RequestCard } from './RequestCard'
import type { MoveRole } from './reschedule'
import { canAsk } from './rescheduleRules'
import { useRequests } from './useRequests'

type Props = {
  lesson: Lesson
  role: MoveRole
  /** Відкрити вибір часу. answerTo — запит, замість якого його пропонують. */
  onMove: (answerTo?: string) => void
  onDone: (moved: boolean) => void
}

/** Перенесення у вікні уроку: відкритий запит або кнопка «Попросити перенести». */
export function LessonReschedule({ lesson, role, onMove, onDone }: Props) {
  const { requests, retry } = useRequests(role, lesson.id)
  const allowed = canAsk(lesson)
  if (requests === undefined) {
    return <p role="status">Перевіряємо, чи просили перенести…</p>
  }
  if (requests === null) {
    return (
      <div role="alert">
        <p className="mb-3">
          Не вдалося перевірити запити на перенесення. Перевірте інтернет.
        </p>
        <Button variant="outline" onClick={retry}>
          Спробувати ще раз
        </Button>
      </div>
    )
  }
  const request = requests[0]
  if (request) {
    return (
      <RequestCard
        request={request}
        onDone={onDone}
        onOther={() => onMove(request.id)}
      />
    )
  }
  if (allowed === 'late') {
    return (
      <p className="text-dim">
        Попросити перенести можна не пізніше ніж за 12 годин до уроку.
      </p>
    )
  }
  return (
    <Button variant="outline" onClick={() => onMove()}>
      Попросити перенести
    </Button>
  )
}
