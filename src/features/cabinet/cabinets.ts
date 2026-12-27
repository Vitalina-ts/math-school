import type { Role } from '../auth/authContext'

export type Section = {
  /** Адреса відносно кабінету. Порожня — головна сторінка кабінету. */
  path: string
  label: string
}

export type Cabinet = {
  path: string
  name: string
  menu: 'side' | 'top'
  sections: Section[]
}

export function cabinetPath(role: Role) {
  return `/${role}`
}

/*
 * Розділи першої версії. Оплати, бібліотеку, робочі години та сповіщення
 * додамо сюди, коли вони зʼявляться.
 */
export const cabinets: Cabinet[] = [
  {
    path: '/admin',
    name: 'Адміністратор',
    menu: 'side',
    sections: [
      { path: 'requests', label: 'Заявки' },
      { path: 'students', label: 'Учні' },
      { path: 'teachers', label: 'Викладачі' },
      { path: 'groups', label: 'Групи' },
      { path: 'calendar', label: 'Календар' },
    ],
  },
  {
    path: '/teacher',
    name: 'Викладач',
    menu: 'side',
    sections: [
      { path: '', label: 'Головна' },
      { path: 'calendar', label: 'Календар' },
      { path: 'homework', label: 'Домашні завдання' },
    ],
  },
  {
    path: '/student',
    name: 'Учень',
    menu: 'top',
    sections: [
      { path: '', label: 'Головна' },
      { path: 'calendar', label: 'Календар' },
      { path: 'homework', label: 'Домашні завдання' },
      { path: 'results', label: 'Результати' },
    ],
  },
]
