import type { Role } from '../auth/authContext'

export type Section = {
  /** Адреса відносно кабінету. Порожня — головна сторінка кабінету. */
  path: string
  label: string
}

export type Cabinet = {
  role: Role
  path: string
  name: string
  menu: 'side' | 'top'
  sections: Section[]
}

/*
 * Розділи першої версії. Оплати й бібліотеку додамо сюди, коли вони зʼявляться.
 */
export const cabinets: Cabinet[] = [
  {
    role: 'admin',
    path: '/admin',
    name: 'Адміністратор',
    menu: 'side',
    sections: [
      { path: 'leads', label: 'Заявки' },
      { path: 'students', label: 'Учні' },
      { path: 'teachers', label: 'Викладачі' },
      { path: 'groups', label: 'Групи' },
      { path: 'calendar', label: 'Календар' },
      { path: 'errors', label: 'Помилки' },
      { path: 'notifications', label: 'Сповіщення' },
    ],
  },
  {
    role: 'teacher',
    path: '/teacher',
    name: 'Викладач',
    menu: 'side',
    sections: [
      { path: '', label: 'Головна' },
      { path: 'calendar', label: 'Календар' },
      { path: 'homework', label: 'Домашні завдання' },
      { path: 'hours', label: 'Робочі години' },
      { path: 'notifications', label: 'Сповіщення' },
    ],
  },
  {
    role: 'student',
    path: '/student',
    name: 'Учень',
    menu: 'top',
    sections: [
      { path: '', label: 'Головна' },
      { path: 'calendar', label: 'Календар' },
      { path: 'homework', label: 'Домашні завдання' },
      { path: 'results', label: 'Результати' },
      { path: 'notifications', label: 'Сповіщення' },
    ],
  },
]
