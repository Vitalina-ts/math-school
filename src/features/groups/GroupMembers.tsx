import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Table } from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { connectionError } from '../accounts/accounts'
import { FormMessage } from '../auth/FormMessage'
import { studentStates } from '../students/filters'
import { stateTones, studentState } from '../students/students'
import { AddMemberModal } from './AddMemberModal'
import { fetchMembers, removeMember, type Group, type Member } from './groups'

type Props = {
  group: Group
  /** Оновити кількість учнів у списку груп. */
  onChanged: () => void
}

export function GroupMembers({ group, onChanged }: Props) {
  const showToast = useToast()
  const heading = useRef<HTMLHeadingElement>(null)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const reload = useCallback(
    () =>
      fetchMembers(group.id).then((result) => {
        setFailed(result === null)
        if (result) setMembers(result)
      }),
    [group.id],
  )
  useEffect(() => {
    void reload()
  }, [reload])

  function changed() {
    void reload()
    onChanged()
  }

  async function remove(member: Member) {
    if (saving) return
    setSaving(true)
    setError(undefined)
    const removed = await removeMember(group.id, member.id)
    setSaving(false)
    setRemoving(null)
    if (removed) {
      showToast(`${member.first_name} ${member.last_name}: більше не в групі`)
      setMembers(
        (current) => current?.filter(({ id }) => id !== member.id) ?? null,
      )
      heading.current?.focus()
    } else {
      setError(`Не вдалося забрати учня. ${connectionError}`)
    }
    changed()
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 ref={heading} tabIndex={-1} className="font-heading text-h3">
          Учні групи
        </h3>
        {group.is_active && (
          <Button
            variant="outline"
            disabled={!members}
            onClick={() => setAdding(true)}
          >
            Додати учня
          </Button>
        )}
      </div>
      <FormMessage error={error} />
      {failed && (
        <div role="alert" className="space-y-3 text-label">
          <p>Не вдалося завантажити склад групи. Перевірте інтернет.</p>
          <Button variant="outline" onClick={() => void reload()}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      {!members && !failed && <p role="status">Завантаження…</p>}
      {members?.length === 0 && (
        <p className="text-label">У групі поки немає учнів.</p>
      )}
      {members && members.length > 0 && (
        <Table
          label="Учні групи"
          rows={members}
          rowKey={({ id }) => id}
          columns={[
            {
              id: 'name',
              label: 'Учень',
              cell: (member) => {
                const state = studentState(member)
                return (
                  <div className="flex flex-wrap items-center gap-x-3">
                    <Link
                      to={`/admin/students/${member.id}`}
                      className="inline-flex min-h-11 items-center text-blue underline underline-offset-4"
                    >
                      {member.first_name} {member.last_name}
                    </Link>
                    {state !== 'active' && (
                      <Badge tone={stateTones[state]}>
                        {studentStates[state]}
                      </Badge>
                    )}
                  </div>
                )
              },
            },
            { id: 'grade', label: 'Клас', cell: (member) => member.grade },
            {
              id: 'remove',
              label: 'Склад',
              cell: (member) => (
                <Button
                  variant="outline"
                  aria-label={`Забрати з групи: ${member.first_name} ${member.last_name}`}
                  onClick={() => setRemoving(member)}
                >
                  Забрати
                </Button>
              ),
            },
          ]}
        />
      )}
      <p className="text-label text-dim">
        Учні не бачать одне одного: лише назву групи, викладача й спільні уроки.
      </p>
      {adding && members && (
        <AddMemberModal
          group={group}
          members={members}
          onClose={() => setAdding(false)}
          onChanged={changed}
        />
      )}
      <Modal
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Забрати з групи?"
        actions={
          <>
            <Button onClick={() => setRemoving(null)}>Скасувати</Button>
            <Button
              variant="danger"
              loading={saving}
              onClick={() => removing && void remove(removing)}
            >
              Забрати
            </Button>
          </>
        }
      >
        <p className="wrap-anywhere">
          {removing?.first_name} {removing?.last_name} перестане бачити групу «
          {group.name}», а викладач групи — цього учня. Історія лишиться, і учня
          можна буде додати знову.
        </p>
      </Modal>
    </section>
  )
}
