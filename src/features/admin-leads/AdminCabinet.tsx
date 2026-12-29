import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { countRecentErrors } from '../admin-errors/errorLog'
import { CabinetLayout } from '../cabinet/CabinetLayout'
import type { Cabinet } from '../cabinet/cabinets'
import { LeadsProvider } from './LeadsProvider'
import { useLeads } from './leadsContext'

/** Помилки за добу. Оновлюється після переходу між розділами. */
function useRecentErrors() {
  const section = useLocation().pathname.split('/')[2]
  const [count, setCount] = useState(0)
  useEffect(() => {
    let current = true
    void countRecentErrors().then((found) => {
      if (current && found !== null) setCount(found)
    })
    return () => {
      current = false
    }
  }, [section])
  return count
}

function AdminLayout({ cabinet }: { cabinet: Cabinet }) {
  const { leads } = useLeads()
  const errors = useRecentErrors()
  const count = leads?.filter(({ status }) => status === 'new').length ?? 0
  return <CabinetLayout cabinet={cabinet} news={{ leads: count, errors }} />
}

/** Кабінет адміністратора: у меню видно кількість нових заявок і помилок. */
export function AdminCabinet({ cabinet }: { cabinet: Cabinet }) {
  return (
    <LeadsProvider>
      <AdminLayout cabinet={cabinet} />
    </LeadsProvider>
  )
}
