import type { Lead } from './leadsContext'

export const formatNames = { individual: 'Індивідуально', group: 'У групі' }

/** Рядок під імʼям у списку: «7 клас, індивідуально». */
export function leadSummary({ grade, format }: Pick<Lead, 'grade' | 'format'>) {
  const parts = [
    grade && `${grade} клас`,
    format && formatNames[format].toLowerCase(),
  ].filter(Boolean)
  return parts.join(', ') || 'Клас і формат не вказано'
}
