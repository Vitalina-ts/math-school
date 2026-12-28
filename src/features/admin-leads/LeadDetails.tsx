import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Select, TextArea } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { formatDateTime } from '../../lib/dates'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { StudentAccount } from '../accounts/StudentAccount'
import { FormMessage } from '../auth/FormMessage'
import { useLeads, type Lead } from './leadsContext'
import { formatNames } from './leadText'
import { leadStatuses, type LeadStatus } from './leadStatus'

const saveError = 'Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.'
const linkClass =
  'inline-flex min-h-11 items-center text-blue underline underline-offset-4'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-t-2 border-line py-2 text-label">
      <dt className="shrink-0">{label}</dt>
      <dd className="min-w-0 text-right font-bold wrap-break-word whitespace-pre-line">
        {children ?? '—'}
      </dd>
    </div>
  )
}

/** Ставте key={lead.id}: чернетка коментаря належить одній заявці. */
export function LeadDetails({ lead }: { lead: Lead }) {
  const { updateLead } = useLeads()
  const showToast = useToast()
  const heading = useRef<HTMLHeadingElement>(null)

  // Вибраний статус, доки база його не підтвердила.
  const [pendingStatus, setPendingStatus] = useState<LeadStatus | null>(null)
  const [statusError, setStatusError] = useState<string>()
  const lastStatus = useRef(lead.status)
  const statusQueue = useRef(Promise.resolve())

  // null — коментар не змінювали.
  const [draft, setDraft] = useState<string | null>(null)
  const [commentError, setCommentError] = useState<string>()
  const [saving, setSaving] = useState(false)

  const dirty = draft !== null && draft.trim() !== (lead.admin_comment ?? '')
  const blocker = useUnsavedChanges(dirty)

  useEffect(() => {
    // На телефоні деталі замінюють список, тож фокус переходить на них.
    if (!window.matchMedia('(min-width: 80rem)').matches) {
      heading.current?.focus()
    }
  }, [])

  // Стрілками на клавіатурі статус можна перебрати швидко: зберігаємо
  // по черзі й лише останній вибір.
  function changeStatus(status: LeadStatus) {
    lastStatus.current = status
    setPendingStatus(status)
    setStatusError(undefined)
    statusQueue.current = statusQueue.current.then(async () => {
      if (lastStatus.current !== status) return
      const saved = await updateLead(lead.id, { status })
      if (lastStatus.current !== status) return
      setPendingStatus(null)
      if (saved) showToast(`Статус: ${leadStatuses[status].label}`)
      else setStatusError(saveError)
    })
  }

  async function saveComment(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const comment = (draft ?? lead.admin_comment ?? '').trim()
    setSaving(true)
    setCommentError(undefined)
    const saved = await updateLead(lead.id, { admin_comment: comment || null })
    setSaving(false)
    if (saved) showToast('Коментар збережено')
    else setCommentError(saveError)
  }

  const status = pendingStatus ?? lead.status
  const { label, tone } = leadStatuses[status]

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
        <h2
          ref={heading}
          tabIndex={-1}
          className="min-w-0 font-heading text-h3 wrap-break-word"
        >
          {lead.name}
        </h2>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <dl>
        <Row label="Клас">{lead.grade}</Row>
        <Row label="Мета">{lead.goal}</Row>
        <Row label="Формат">{lead.format && formatNames[lead.format]}</Row>
        <Row label="Телефон">
          {lead.phone && (
            <a
              href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}
              className={linkClass}
            >
              {lead.phone}
            </a>
          )}
        </Row>
        <Row label="Telegram">
          {lead.telegram && /^@\w+$/.test(lead.telegram) ? (
            <a
              href={`https://t.me/${lead.telegram.slice(1)}`}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              {lead.telegram}
            </a>
          ) : (
            lead.telegram
          )}
        </Row>
        <Row label="Коментар із сайту">{lead.comment}</Row>
        <Row label="Отримано">{formatDateTime(lead.created_at)}</Row>
        <Row label="Згоду надано">{formatDateTime(lead.consent_at)}</Row>
      </dl>
      <div className="mt-4 space-y-5">
        <Select
          label="Статус"
          value={status}
          error={statusError}
          onChange={(event) => changeStatus(event.target.value as LeadStatus)}
        >
          {Object.entries(leadStatuses).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <StudentAccount lead={lead} />
        <form
          onSubmit={(event) => void saveComment(event)}
          className="space-y-3"
        >
          <TextArea
            label="Коментар адміністратора"
            value={draft ?? lead.admin_comment ?? ''}
            maxLength={2000}
            readOnly={saving}
            hint={dirty ? 'Є незбережені зміни' : undefined}
            onChange={(event) => setDraft(event.target.value)}
          />
          <FormMessage error={commentError} />
          <Button type="submit" loading={saving}>
            Зберегти коментар
          </Button>
        </form>
      </div>
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Коментар не збережено"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Не зберігати
            </Button>
          </>
        }
      >
        <p>Якщо перейти зараз, зміни в коментарі зникнуть.</p>
      </Modal>
    </Card>
  )
}
