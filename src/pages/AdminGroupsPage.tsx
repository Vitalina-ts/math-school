import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { fetchTeachers, type Teacher } from '../features/accounts/accounts'
import { plural } from '../features/accounts/accountText'
import { GroupDetails } from '../features/groups/GroupDetails'
import { fetchGroups, type Group } from '../features/groups/groups'
import { colorClass } from '../features/students/studentColors'

const linkId = (id: string) => `group-${id}`

function GroupList({
  groups,
  currentId,
}: {
  groups: Group[]
  currentId?: string
}) {
  if (groups.length === 0) return <p>Груп ще немає. Створіть першу.</p>
  return (
    <ul className="space-y-3">
      {groups.map((group) => (
        <li key={group.id}>
          <Link
            id={linkId(group.id)}
            to={`/admin/groups/${group.id}`}
            aria-current={group.id === currentId || undefined}
            className={`block rounded-14 border-3 p-4 text-label hover:border-bline aria-[current]:border-ink ${
              group.is_active && group.color
                ? `border-transparent ${colorClass(group.color)}`
                : 'border-line bg-white'
            }`}
          >
            <span className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0 text-h3 wrap-anywhere">
                {group.name}
              </span>
              <Badge tone={group.is_active ? 'mint' : 'line'}>
                {group.is_active ? 'Активна' : 'Закрита'}
              </Badge>
            </span>
            <span className="mt-2 block wrap-anywhere">
              {group.teacher_name}
            </span>
            <span className="mt-1 block">
              {plural(group.member_count, 'учень', 'учні', 'учнів')}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function AdminGroupsPage() {
  // «new» — форма нової групи.
  const { groupId } = useParams()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [teachers, setTeachers] = useState<Teacher[] | null>(null)
  const [failed, setFailed] = useState(false)
  const openedId = useRef(groupId)
  const group = groups?.find(({ id }) => id === groupId)

  const reload = useCallback(
    () =>
      fetchGroups().then((result) => {
        setFailed(result === null)
        if (result) setGroups(result)
        return result
      }),
    [],
  )
  const loadAll = useCallback(
    () =>
      Promise.all([fetchTeachers(), reload()]).then(([result]) => {
        if (result) setTeachers(result)
        else setFailed(true)
      }),
    [reload],
  )
  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // «Назад» на телефоні повертає до тієї самої групи у списку.
  useEffect(() => {
    if (!groupId && openedId.current) {
      document.getElementById(linkId(openedId.current))?.focus()
    }
    openedId.current = groupId
  }, [groupId])

  const retry = (
    <div role="alert">
      <p className="mb-4">Не вдалося завантажити групи. Перевірте інтернет.</p>
      <Button onClick={() => void loadAll()}>Спробувати ще раз</Button>
    </div>
  )

  if (!groups || !teachers) {
    return (
      <>
        <h1 className="font-heading text-h2">Групи</h1>
        <div className="mt-6">
          {failed ? retry : <p role="status">Завантаження…</p>}
        </div>
      </>
    )
  }

  return (
    <>
      <div
        className={`flex flex-wrap items-center justify-between gap-4 ${groupId ? 'max-xl:hidden' : ''}`}
      >
        <h1 className="font-heading text-h2">Групи</h1>
        <Link
          to="/admin/groups/new"
          className="inline-flex min-h-12 items-center rounded-10 border-2 border-blue bg-blue px-4.5 py-2.5 text-label font-bold text-white hover:brightness-95"
        >
          Створити групу
        </Link>
      </div>
      <div className="xl:mt-6 xl:grid xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start xl:gap-7">
        <div className={`mt-6 xl:mt-0 ${groupId ? 'max-xl:hidden' : ''}`}>
          <GroupList groups={groups} currentId={groupId} />
        </div>
        <div className={groupId ? '' : 'max-xl:hidden'}>
          {groupId && (
            <Link
              to="/admin/groups"
              className="mb-3 inline-flex min-h-11 items-center font-bold text-blue underline underline-offset-4 xl:hidden"
            >
              ← Усі групи
            </Link>
          )}
          {group || groupId === 'new' ? (
            <GroupDetails
              key={groupId}
              group={group}
              teachers={teachers}
              reload={reload}
            />
          ) : (
            <Card>
              {groupId && failed ? (
                retry
              ) : (
                <p>
                  {groupId
                    ? 'Групу не знайдено. Перевірте адресу або виберіть групу зі списку.'
                    : 'Виберіть групу зі списку або створіть нову.'}
                </p>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  )
}
