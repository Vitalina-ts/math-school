import { useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { formatPeriod } from '../../lib/dates'
import {
  answerReschedule,
  moveErrors,
  withdrawReschedule,
  type RescheduleRequest,
} from './reschedule'

type Props = {
  request: RescheduleRequest
  /** Запит закрито. moved — урок перенесено. */
  onDone: (moved: boolean) => void
  onOther: () => void
}

/** Запит, що чекає на відповідь: чужий можна погодити, свій — відкликати. */
export function RequestCard({ request, onDone, onOther }: Props) {
  const [busy, setBusy] = useState<'accept' | 'decline' | 'withdraw'>()
  const [error, setError] = useState('')
  const toast = useToast()
  const { mine, other, reason } = request

  async function act(action: NonNullable<typeof busy>) {
    setError('')
    setBusy(action)
    const result =
      action === 'withdraw'
        ? await withdrawReschedule(request.id)
        : await answerReschedule(request.id, action === 'accept')
    setBusy(undefined)
    if (result === 'saved') {
      toast(
        {
          accept: 'Урок перенесено.',
          decline: 'Запит відхилено. Урок лишається в старий час.',
          withdraw: 'Запит відкликано.',
        }[action],
      )
      onDone(action === 'accept')
    } else if (result === 'closed' || result === 'missing') {
      toast(moveErrors.closed)
      onDone(false)
    } else {
      setError(
        result === 'busy'
          ? `${moveErrors.busy} Запропонуйте інший або відхиліть запит.`
          : moveErrors[result],
      )
    }
  }

  return (
    <div className="rounded-14 border-2 border-blue bg-white p-4 text-label text-ink">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{mine ? 'Чекає на відповідь' : 'Потрібна ваша відповідь'}</Badge>
        {other && <span className="font-bold wrap-anywhere">{other}</span>}
      </div>
      <dl className="mt-3 grid gap-2">
        <div>
          <dt className="text-dim">Зараз</dt>
          <dd>{formatPeriod(request.old_starts_at, request.old_ends_at)}</dd>
        </div>
        <div>
          <dt className="text-dim">Новий час</dt>
          <dd className="font-bold">
            {formatPeriod(request.new_starts_at, request.new_ends_at)}
          </dd>
        </div>
        {reason && (
          <div>
            <dt className="text-dim">Причина</dt>
            <dd className="wrap-anywhere whitespace-pre-line">{reason}</dd>
          </div>
        )}
      </dl>
      {error && (
        <p role="alert" className="mt-3 font-medium text-redt">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {mine ? (
          <Button
            variant="outline"
            loading={busy === 'withdraw'}
            disabled={busy !== undefined && busy !== 'withdraw'}
            onClick={() => void act('withdraw')}
          >
            Відкликати запит
          </Button>
        ) : (
          <>
            <Button
              loading={busy === 'accept'}
              disabled={busy !== undefined && busy !== 'accept'}
              onClick={() => void act('accept')}
            >
              Погодити
            </Button>
            <Button
              variant="outline"
              disabled={busy !== undefined}
              onClick={onOther}
            >
              Запропонувати інший час
            </Button>
            <Button
              variant="danger"
              loading={busy === 'decline'}
              disabled={busy !== undefined && busy !== 'decline'}
              onClick={() => void act('decline')}
            >
              Відхилити
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
