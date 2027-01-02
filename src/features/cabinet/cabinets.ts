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

/* Оплати бачить лише адміністратор. */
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
      { path: 'library', label: 'Бібліотека' },
      { path: 'payments', label: 'Оплати' },
      { path: 'site', label: 'Сайт' },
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
      { path: 'library', label: 'Бібліотека' },
      { path: 'games', label: 'Ігри' },
      { path: 'resources', label: 'Додаткові ресурси' },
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
      { path: 'materials', label: 'Матеріали' },
      { path: 'results', label: 'Результати' },
      { path: 'notifications', label: 'Сповіщення' },
    ],
  },
]
