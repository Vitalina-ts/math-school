import { createContext, useContext } from 'react'
import type { LeadStatus } from './leadStatus'

export type Lead = {
  id: string
  name: string
  grade: number | null
  goal: string | null
  format: 'individual' | 'group' | null
  phone: string | null
  telegram: string | null
  comment: string | null
  consent_at: string
  status: LeadStatus
  admin_comment: string | null
  /** Акаунт, створений із заявки. */
  student_id: string | null
  created_at: string
}

export type Leads = {
  /** null, доки список не завантажено. */
  leads: Lead[] | null
  failed: boolean
  reload: () => Promise<void>
  /** Повертає false, якщо зберегти не вдалося. */
  updateLead: (
    id: string,
    change: Partial<Pick<Lead, 'status' | 'admin_comment'>>,
  ) => Promise<boolean>
}

export const LeadsContext = createContext<Leads | null>(null)

export function useLeads() {
  const leads = useContext(LeadsContext)
  if (!leads) throw new Error('useLeads must be used inside LeadsProvider')
  return leads
}
