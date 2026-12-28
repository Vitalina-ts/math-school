import type { ReactNode } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { formatPeriod } from '../../lib/dates'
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
  withNotes?: boolean
  /** Є — показуємо «Змінити». */
  onEdit?: () => void
  /** Є — показуємо «Продовжити серію». */
  onExtend?: () => void
  onClose: () => void
}

export function LessonDetails({
  lesson,
  withNotes,
  onEdit,
  onExtend,
  onClose,
}: Props) {
  const status = lessonStatuses[lesson.status]
  const cancelled = lesson.status === 'cancelled'
  return (
    <Modal
      open
      onClose={onClose}
      title={lesson.name}
      actions={
        <>
          {lesson.url && !cancelled && (
            <a
              href={lesson.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center rounded-10 border-2 border-blue bg-blue px-4.5 py-2.5 text-label font-bold text-white hover:brightness-95"
            >
              Приєднатися
              <span className="sr-only"> (відкриється нова вкладка)</span>
            </a>
          )}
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
        {!lesson.url && !cancelled && (
          <p className="mt-4">Посилання на урок ще не додано.</p>
        )}
      </div>
    </Modal>
  )
}
