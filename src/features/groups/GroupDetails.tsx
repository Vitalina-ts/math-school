import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { useUnsavedChanges } from '../../lib/unsavedChanges'
import { connectionError, type Teacher } from '../accounts/accounts'
import { plural } from '../accounts/accountText'
import { FormMessage } from '../auth/FormMessage'
import { isChanged, toDraft, type GroupDraft } from './groupDraft'
import { GroupForm } from './GroupForm'
import { GroupMembers } from './GroupMembers'
import { setGroupActive, type Group } from './groups'

type Props = {
  /** Немає — створюємо нову. */
  group?: Group
  teachers: Teacher[]
  reload: () => Promise<Group[] | null>
}

/** Ставте key={group.id}: чернетка належить одній групі. */
export function GroupDetails({ group, teachers, reload }: Props) {
  const navigate = useNavigate()
  const showToast = useToast()
  const heading = useRef<HTMLHeadingElement>(null)
  // null — не змінювали.
  const [draft, setDraft] = useState<GroupDraft | null>(null)
  const [createdId, setCreatedId] = useState<string>()
  const [closing, setClosing] = useState<Group | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const saved = toDraft(group)
  const dirty = draft !== null && isChanged(saved, draft)
  const blocker = useUnsavedChanges(dirty)

  useEffect(() => {
    // На телефоні деталі замінюють список, тож фокус переходить на них.
    if (!window.matchMedia('(min-width: 80rem)').matches) {
      heading.current?.focus()
    }
  }, [])

  // Після хука вище: на цей час перехід уже ніщо не зупиняє.
  useEffect(() => {
    if (createdId)
      void navigate(`/admin/groups/${createdId}`, { replace: true })
  }, [createdId, navigate])

  async function handleSaved(id: string) {
    await reload()
    setDraft(null)
    if (!group) setCreatedId(id)
  }

  async function change(target: Group, isActive: boolean) {
    setSaving(true)
    setError(undefined)
    const done = await setGroupActive(target.id, isActive)
    if (done) {
      showToast(isActive ? 'Групу знову відкрито' : 'Групу закрито')
      await reload()
    } else setError(`Не вдалося зберегти. ${connectionError}`)
    setSaving(false)
    setClosing(null)
  }

  async function handleClose(target: Group) {
    setSaving(true)
    setError(undefined)
    // Уроки могли додати, доки сторінка була відкрита.
    const fresh = (await reload())?.find(({ id }) => id === target.id)
    setSaving(false)
    if (fresh) setClosing(fresh)
    else setError(`Не вдалося перевірити уроки групи. ${connectionError}`)
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2
          ref={heading}
          tabIndex={-1}
          className="min-w-0 font-heading text-h3 wrap-anywhere"
        >
          {group ? group.name : 'Нова група'}
        </h2>
        {group && !group.is_active && <Badge tone="line">Закрита</Badge>}
      </div>
      <div className="mt-5 space-y-8">
        <GroupForm
          group={group}
          teachers={teachers}
          draft={draft ?? saved}
          dirty={dirty}
          onChange={setDraft}
          onSaved={handleSaved}
        />
        {group && (
          <>
            <GroupMembers group={group} onChanged={() => void reload()} />
            <div className="space-y-3 border-t-2 border-line pt-6">
              {!group.is_active && (
                <p className="text-label">
                  Групу закрито: викладач не бачить її учнів, додати нових не
                  можна. Історія збережена.
                </p>
              )}
              <FormMessage error={error} />
              <Button
                variant={group.is_active ? 'danger' : 'outline'}
                loading={saving}
                onClick={() =>
                  void (group.is_active
                    ? handleClose(group)
                    : change(group, true))
                }
              >
                {group.is_active ? 'Закрити групу' : 'Відкрити знову'}
              </Button>
            </div>
          </>
        )}
      </div>
      <Modal
        open={closing !== null}
        onClose={() => setClosing(null)}
        title="Закрити групу?"
        actions={
          <>
            <Button onClick={() => setClosing(null)}>Скасувати</Button>
            <Button
              variant="danger"
              loading={saving}
              onClick={() => closing && void change(closing, false)}
            >
              Закрити групу
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {closing && closing.planned_lesson_count > 0 && (
            <p className="font-bold">
              У групи ще{' '}
              {plural(
                closing.planned_lesson_count,
                'майбутній урок',
                'майбутні уроки',
                'майбутніх уроків',
              )}
              . Самі вони не скасуються: зробіть це в календарі.
            </p>
          )}
          {closing && closing.member_count > 0 && (
            <p>
              У складі лишиться{' '}
              {plural(closing.member_count, 'учень', 'учні', 'учнів')}. Щоб
              додати їх до іншої групи, спершу заберіть звідси.
            </p>
          )}
          <p>
            Викладач перестане бачити учнів групи. Уроки, роботи й оцінки
            збережуться, а групу можна відкрити знову.
          </p>
        </div>
      </Modal>
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Зміни не збережено"
        actions={
          <>
            <Button onClick={() => blocker.reset?.()}>Залишитися</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Не зберігати
            </Button>
          </>
        }
      >
        <p>Якщо перейти зараз, зміни в даних групи зникнуть.</p>
      </Modal>
    </Card>
  )
}
