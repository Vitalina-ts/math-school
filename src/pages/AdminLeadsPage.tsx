import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Tabs } from '../components/ui/Tabs'
import { LeadDetails } from '../features/admin-leads/LeadDetails'
import { useLeads, type Lead } from '../features/admin-leads/leadsContext'
import {
  groupByTab,
  leadStatuses,
  leadTabs,
  tabOf,
  type LeadTab,
} from '../features/admin-leads/leadStatus'
import { leadSummary } from '../features/admin-leads/leadText'
import { formatDateTime } from '../lib/dates'

const linkId = (id: string) => `lead-${id}`

function LeadList({ leads, currentId }: { leads: Lead[]; currentId?: string }) {
  if (leads.length === 0) return <p>Тут поки немає заявок.</p>
  return (
    <ul className="space-y-3">
      {leads.map((lead) => (
        <li key={lead.id}>
          <Link
            id={linkId(lead.id)}
            to={`/admin/leads/${lead.id}`}
            aria-current={lead.id === currentId || undefined}
            className="block rounded-14 border-2 border-line bg-white p-4 text-label hover:border-bline aria-[current]:border-blue aria-[current]:bg-tab"
          >
            <span className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0 font-bold wrap-break-word">
                {lead.name}
              </span>
              <Badge tone={leadStatuses[lead.status].tone}>
                {leadStatuses[lead.status].label}
              </Badge>
            </span>
            <span className="mt-1.5 flex flex-wrap justify-between gap-x-4">
              <span>{leadSummary(lead)}</span>
              <span className="text-dim">
                {formatDateTime(lead.created_at)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function AdminLeadsPage() {
  const { leadId } = useParams()
  const { leads, failed, reload } = useLeads()
  const [tab, setTab] = useState<LeadTab | null>(null)
  const openedId = useRef(leadId)
  const lead = leads?.find(({ id }) => id === leadId)

  // Після оновлення сторінки відкриваємо вкладку вибраної заявки. Далі вкладку
  // міняє лише людина, навіть якщо заявка отримала інший статус.
  if (leads && !tab) setTab(lead ? tabOf(lead.status) : 'open')

  // «Назад» на телефоні повертає до тієї самої заявки у списку.
  useEffect(() => {
    if (!leadId && openedId.current) {
      document.getElementById(linkId(openedId.current))?.focus()
    }
    openedId.current = leadId
  }, [leadId])

  if (!leads || !tab) {
    return (
      <>
        <h1 className="font-heading text-h2">Заявки</h1>
        <div className="mt-6" role={failed ? 'alert' : 'status'}>
          {failed ? (
            <>
              <p className="mb-4">
                Не вдалося завантажити заявки. Перевірте інтернет.
              </p>
              <Button onClick={() => void reload()}>Спробувати ще раз</Button>
            </>
          ) : (
            <p>Завантаження…</p>
          )}
        </div>
      </>
    )
  }

  const groups = groupByTab(leads)
  return (
    <>
      <h1 className={`font-heading text-h2 ${leadId ? 'hidden xl:block' : ''}`}>
        Заявки
      </h1>
      <div className="xl:mt-6 xl:grid xl:grid-cols-[32.5rem_minmax(0,1fr)] xl:items-start xl:gap-7">
        <div className={`mt-6 xl:mt-0 ${leadId ? 'hidden xl:block' : ''}`}>
          <Tabs
            label="Заявки за станом"
            selected={tab}
            onSelect={(id) => setTab(id as LeadTab)}
            tabs={(Object.keys(leadTabs) as LeadTab[]).map((id) => ({
              id,
              label: `${leadTabs[id]} ${groups[id].length}`,
              content: <LeadList leads={groups[id]} currentId={leadId} />,
            }))}
          />
        </div>
        <div className={leadId ? '' : 'hidden xl:block'}>
          {leadId && (
            <Link
              to="/admin/leads"
              className="mb-3 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4 xl:hidden"
            >
              ← Назад
            </Link>
          )}
          {lead ? (
            <LeadDetails key={lead.id} lead={lead} />
          ) : (
            <Card>
              <p>
                {leadId
                  ? 'Заявку не знайдено. Перевірте адресу або виберіть заявку зі списку.'
                  : 'Виберіть заявку зі списку.'}
              </p>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
