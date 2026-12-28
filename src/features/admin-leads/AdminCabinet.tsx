import { CabinetLayout } from '../cabinet/CabinetLayout'
import type { Cabinet } from '../cabinet/cabinets'
import { LeadsProvider } from './LeadsProvider'
import { useLeads } from './leadsContext'

function AdminLayout({ cabinet }: { cabinet: Cabinet }) {
  const { leads } = useLeads()
  const count = leads?.filter(({ status }) => status === 'new').length ?? 0
  return <CabinetLayout cabinet={cabinet} news={{ leads: count }} />
}

/** Кабінет адміністратора: у меню видно кількість нових заявок. */
export function AdminCabinet({ cabinet }: { cabinet: Cabinet }) {
  return (
    <LeadsProvider>
      <AdminLayout cabinet={cabinet} />
    </LeadsProvider>
  )
}
