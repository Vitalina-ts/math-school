import type { ReactNode } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { formatPeriod } from '../../lib/dates'
import { JoinLink } from './JoinLink'
import { lessonStatuses, lessonTypes, type Lesson } from './lessons'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t-2 border-line py-2.5">
      <dt className="text-dim">{label}</dt>
      <dd className="mt-0.5 font-bold wrap-anywhere whitespace-pre-line">
        {children || '—'}
      </dd>
    </div>
  )
}

type Props = {
  lesson: Lesson
  title: string
  withNotes?: boolean
  /** Є — показуємо «Змінити». */
  onEdit?: () => void
  /** Є — показуємо «Продовжити серію». */
  onExtend?: () => void
  /** Перенесення за згодою обох. */
  children?: ReactNode
  onClose: () => void
}

export function LessonDetails({
  lesson,
  title,
  withNotes,
  onEdit,
  onExtend,
  children,
  onClose,
}: Props) {
  const status = lessonStatuses[lesson.status]
  const cancelled = lesson.status === 'cancelled'
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          {onEdit && (
            <Button variant="outline" onClick={onEdit}>
              Змінити
            </Button>
          )}
          {onExtend && (
            <Button variant="outline" onClick={onExtend}>
              Продовжити серію
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Закрити
          </Button>
        </>
      }
    >
      <div className="text-label">
        <div className="mb-3 flex flex-wrap gap-2">
          <Badge tone="line">{lessonTypes[lesson.type]}</Badge>
          <Badge tone={status.tone}>{status.label}</Badge>
          {lesson.series_id && <Badge tone="yel">Щотижня</Badge>}
        </div>
        <dl>
          <Row label="Час (за Києвом)">
            {formatPeriod(lesson.starts_at, lesson.ends_at)}
          </Row>
        </dl>
        {/* Над рештою: на телефоні довгий текст не має ховати цю кнопку. */}
        {!cancelled && (
          <div className="mb-4">
            {lesson.url ? (
              <JoinLink url={lesson.url} />
            ) : (
              <p>Посилання на урок ще не додано.</p>
            )}
          </div>
        )}
        {children && <div className="mb-4">{children}</div>}
        <dl>
          {lesson.teacher && <Row label="Викладач">{lesson.teacher}</Row>}
          <Row label="Тема">{lesson.topic}</Row>
          <Row label="Що підготувати">{lesson.preparation}</Row>
        </dl>
        {withNotes && (
          <div className="mt-2 rounded-14 bg-yel/35 p-4">
            <h3 className="font-bold">Приватна нотатка</h3>
            <p className="mt-1 wrap-anywhere whitespace-pre-line">
              {lesson.note ?? 'Нотатки до цього уроку немає.'}
            </p>
          </div>
        )}
      </div>
    </Modal>
  )
}
