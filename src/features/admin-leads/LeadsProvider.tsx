import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { supabase } from '../../lib/supabase'
import { LeadsContext, type Lead, type Leads } from './leadsContext'

const columns =
  'id, name, grade, goal, format, phone, telegram, comment, consent_at, status, admin_comment, student_id, created_at'

/** База віддає щонайбільше стільки рядків за раз. */
const pageSize = 1000

async function fetchLeads() {
  if (!supabase) return null
  const leads: Lead[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('leads')
      .select(columns)
      .order('created_at', { ascending: false })
      .order('id')
      .range(leads.length, leads.length + pageSize - 1)
    if (error) return null
    leads.push(...(data as Lead[]))
    if (data.length < pageSize) return leads
  }
}

/** Заявки для всього кабінету: список на сторінці й кількість нових у меню. */
export function LeadsProvider({ children }: { children: ReactNode }) {
  const section = useLocation().pathname.split('/')[2]
  const [leads, setLeads] = useState<Lead[] | null>(null)
  const [failed, setFailed] = useState(false)
  // Відповідь, старіша за останню зміну, не має повернути старі дані.
  const version = useRef(0)

  const reload = useCallback(() => {
    const current = ++version.current
    return fetchLeads().then((result) => {
      if (version.current !== current) return
      setFailed(result === null)
      if (result) setLeads(result)
    })
  }, [])

  // Нові заявки зʼявляються після переходу між розділами й повернення на вкладку.
  useEffect(() => {
    void reload()
  }, [reload, section])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [reload])

  const updateLead: Leads['updateLead'] = async (id, change) => {
    if (!supabase) return false
    const { data, error } = await supabase
      .from('leads')
      .update(change)
      .eq('id', id)
      .select(columns)
      .maybeSingle()
    if (error || !data) return false
    version.current++
    const saved = data as Lead
    setLeads(
      (all) => all?.map((lead) => (lead.id === id ? saved : lead)) ?? null,
    )
    return true
  }

  return (
    <LeadsContext value={{ leads, failed, reload, updateLead }}>
      {children}
    </LeadsContext>
  )
}
