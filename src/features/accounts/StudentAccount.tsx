import { useEffect, useState } from 'react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { useLeads, type Lead } from '../admin-leads/leadsContext'
import { fetchAccount, fetchTeachers, type Teacher } from './accounts'
import { InviteModal } from './InviteModal'
import { ResendButton } from './ResendButton'

type Account = Awaited<ReturnType<typeof fetchAccount>>

function AccountStatus({ studentId }: { studentId: string }) {
  // undefined — ще завантажується, null — не вдалося.
  const [account, setAccount] = useState<Account | undefined>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void fetchAccount(studentId).then((result) => {
      if (current) setAccount(result)
    })
    return () => {
      current = false
    }
  }, [studentId, attempt])

  function reload() {
    setAccount(undefined)
    setAttempt((value) => value + 1)
  }

  if (account === undefined) return <p role="status">Завантаження…</p>
  if (account === null) {
    return (
      <div role="alert" className="space-y-3">
        <p>Не вдалося завантажити акаунт. Перевірте інтернет.</p>
        <Button variant="outline" onClick={reload}>
          Спробувати ще раз
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 wrap-anywhere">{account.email}</p>
        <Badge tone={account.is_pending ? 'yel' : 'mint'}>
          {account.is_pending ? 'Ще не увійшов' : 'Акаунт активний'}
        </Badge>
      </div>
      {account.is_pending && (
        <ResendButton
          id={studentId}
          email={account.email}
          onOutdated={reload}
        />
      )}
    </div>
  )
}

/** Акаунт учня в заявці: створити або побачити, чи учень уже увійшов. */
export function StudentAccount({ lead }: { lead: Lead }) {
  const { reload } = useLeads()
  const [open, setOpen] = useState(false)
  const [teachers, setTeachers] = useState<Teacher[] | null>([])
  const [loading, setLoading] = useState(false)

  async function handleOpen() {
    setLoading(true)
    setTeachers(await fetchTeachers())
    setLoading(false)
    setOpen(true)
  }

  return (
    <section className="space-y-3 rounded-14 bg-paper p-5 text-label">
      <h3 className="font-bold">Акаунт учня</h3>
      {lead.student_id ? (
        <AccountStatus studentId={lead.student_id} />
      ) : (
        <>
          <Button loading={loading} onClick={() => void handleOpen()}>
            Створити акаунт учня
          </Button>
          <InviteModal
            role="student"
            lead={lead}
            teachers={teachers}
            open={open}
            onClose={() => setOpen(false)}
            onInvited={() => void reload()}
          />
        </>
      )}
    </section>
  )
}
