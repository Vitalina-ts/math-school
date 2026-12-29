import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useToast } from '../components/ui/Toast'
import type { Role } from '../features/auth/authContext'
import { homeworkLink } from '../features/homework/homeworkStyles'
import {
  getNotifications,
  markRead,
  pageSize,
  useRefreshUnread,
} from '../features/notifications/notifications'
import {
  notificationLink,
  notificationText,
  type Notification,
} from '../features/notifications/notificationText'
import { formatDateTime } from '../lib/dates'

const emptyText: Record<Role, string> = {
  student: 'Тут зʼявляться новини про уроки й домашні завдання.',
  teacher: 'Тут зʼявляться здані роботи й нові учні.',
  admin: 'Тут зʼявляться нові заявки.',
}

/** Сповіщення: одна сторінка для всіх ролей. */
export function NotificationsPage({ role }: { role: Role }) {
  // undefined — завантажується, null — не вдалося.
  const [items, setItems] = useState<Notification[] | null>()
  const [limit, setLimit] = useState(pageSize)
  const [attempt, setAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const refreshUnread = useRefreshUnread()
  const toast = useToast()

  useEffect(() => {
    let active = true
    // На один більше, щоб знати, чи є старіші.
    void getNotifications(limit + 1).then((found) => {
      if (active) setItems((before) => found ?? before ?? null)
    })
    return () => {
      active = false
    }
  }, [limit, attempt])

  const shown = items?.slice(0, limit)
  const unread = shown?.filter(({ read_at }) => !read_at) ?? []

  async function markShown() {
    setSaving(true)
    const saved = await markRead(unread.map(({ id }) => id))
    setSaving(false)
    if (!saved) {
      toast('Не вдалося зберегти. Перевірте інтернет і спробуйте ще раз.')
      return
    }
    // Кнопка зникне, тож фокус переходить на заголовок.
    titleRef.current?.focus()
    setAttempt((value) => value + 1)
    refreshUnread()
  }

  return (
    <>
      <div className="flex max-w-3xl flex-wrap items-center justify-between gap-4">
        <h1 ref={titleRef} tabIndex={-1} className="font-heading text-h2">
          Сповіщення
        </h1>
        {unread.length > 0 && (
          <Button
            variant="outline"
            loading={saving}
            onClick={() => void markShown()}
          >
            Позначити прочитаними
          </Button>
        )}
      </div>
      {items === undefined && (
        <p role="status" className="mt-6">
          Завантаження…
        </p>
      )}
      {items === null && (
        <div role="alert" className="mt-6">
          <p className="mb-4">
            Не вдалося завантажити сповіщення. Перевірте інтернет.
          </p>
          <Button
            onClick={() => {
              setItems(undefined)
              setAttempt(attempt + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {shown?.length === 0 && (
        <p className="mt-6 text-dim">Сповіщень ще немає. {emptyText[role]}</p>
      )}
      {shown && shown.length > 0 && (
        <ul className="mt-6 grid max-w-3xl gap-3">
          {shown.map((item) => {
            const { title, lines } = notificationText(item)
            const link = notificationLink(item, role)
            return (
              <li
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-14 border-2 bg-white p-4 ${item.read_at ? 'border-line' : 'border-blue'}`}
              >
                <div className="min-w-0 flex-[1_1_16rem] text-label">
                  <h2 className="flex flex-wrap items-center gap-2 text-body font-bold">
                    {title}
                    {!item.read_at && <Badge>Нове</Badge>}
                  </h2>
                  {lines.map((line) => (
                    <p key={line} className="mt-1 wrap-anywhere">
                      {line}
                    </p>
                  ))}
                  <p className="mt-1 text-dim">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>
                <Link
                  to={link.to}
                  onClick={() => {
                    if (!item.read_at) {
                      void markRead([item.id]).then(refreshUnread)
                    }
                  }}
                  className={homeworkLink}
                >
                  {link.label}
                  <span className="sr-only">: {title}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {items && items.length > limit && (
        <div className="mt-5">
          <Button variant="soft" onClick={() => setLimit(limit + pageSize)}>
            Показати старіші
          </Button>
        </div>
      )}
    </>
  )
}
