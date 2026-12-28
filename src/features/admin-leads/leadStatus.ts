export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'trial_scheduled'
  | 'trial_done'
  | 'agreeing_terms'
  | 'active'
  | 'rejected'
  | 'paused'

type Tone = 'yel' | 'mint' | 'pink' | 'peach' | 'lav' | 'line'

/** Порядок — шлях заявки від першого контакту до навчання. */
export const leadStatuses: Record<LeadStatus, { label: string; tone: Tone }> = {
  new: { label: 'Нова', tone: 'yel' },
  contacted: { label: 'Звʼязалися', tone: 'peach' },
  trial_scheduled: { label: 'Пробне призначено', tone: 'lav' },
  trial_done: { label: 'Пробне проведено', tone: 'lav' },
  agreeing_terms: { label: 'Узгоджуємо умови', tone: 'mint' },
  active: { label: 'Навчається', tone: 'mint' },
  rejected: { label: 'Відмова', tone: 'pink' },
  paused: { label: 'Пауза', tone: 'line' },
}

export type LeadTab = 'open' | 'rejected' | 'paused' | 'finished'

export const leadTabs: Record<LeadTab, string> = {
  open: 'Активні',
  rejected: 'Відмова',
  paused: 'Пауза',
  finished: 'Завершені',
}

export function tabOf(status: LeadStatus): LeadTab {
  if (status === 'rejected' || status === 'paused') return status
  return status === 'active' ? 'finished' : 'open'
}

export function groupByTab<T extends { status: LeadStatus }>(leads: T[]) {
  const groups: Record<LeadTab, T[]> = {
    open: [],
    rejected: [],
    paused: [],
    finished: [],
  }
  for (const lead of leads) groups[tabOf(lead.status)].push(lead)
  return groups
}
