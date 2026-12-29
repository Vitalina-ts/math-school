import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { plural } from '../accounts/accountText'
import {
  balanceText,
  entryNames,
  formatMoney,
  shortDay,
  type Account,
  type AccountEntry,
} from './payments'
import { fetchStudentAccount } from './paymentsApi'

const step = 10

function Entry({ entry }: { entry: AccountEntry }) {
  const { kind, amount, lessons, day, note, cancelled } = entry
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 wrap-anywhere">
        <p className="font-bold">{entryNames[kind]}</p>
        <p className="text-dim">{shortDay(day)}</p>
        {cancelled ? <p>Скасовано: {note}</p> : note && <p>{note}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className={cancelled ? 'line-through' : 'font-bold'}>
          {amount
            ? `${amount > 0 ? '+' : '−'}${formatMoney(Math.abs(amount))}`
            : 'З пакета'}
        </p>
        {lessons !== 0 && (
          <p>
            {lessons > 0 ? '+' : '−'}
            {plural(Math.abs(lessons), 'заняття', 'заняття', 'занять')}
          </p>
        )}
      </div>
    </li>
  )
}

/** Звідки борг чи аванс учня: уроки, пакети й платежі від найновіших. */
export function StudentAccount({ studentId }: { studentId: string }) {
  // undefined — завантажується, null — не вдалося.
  const [account, setAccount] = useState<Account | null>()
  const [attempt, setAttempt] = useState(0)
  const [shown, setShown] = useState(step)

  useEffect(() => {
    let current = true
    void fetchStudentAccount(studentId).then((value) => {
      if (current) setAccount(value)
    })
    return () => {
      current = false
    }
  }, [studentId, attempt])

  return (
    <section className="rounded-14 border-2 border-line bg-white p-6">
      <h2 className="font-heading text-h3">Нарахування та платежі</h2>
      {account === undefined && (
        <p role="status" className="mt-3">
          Завантаження…
        </p>
      )}
      {account === null && (
        <div role="alert" className="mt-3">
          <p className="mb-4">
            Не вдалося завантажити нарахування. Перевірте інтернет.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setAccount(undefined)
              setAttempt(attempt + 1)
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {account && (
        <div className="mt-3 text-label">
          <p className="text-body font-bold">{balanceText(account.balance)}</p>
          {account.lessons_left > 0 && (
            <p>
              У пакеті лишилося{' '}
              {plural(account.lessons_left, 'заняття', 'заняття', 'занять')}
            </p>
          )}
          {account.entries.length ? (
            <ul className="mt-2 divide-y-2 divide-line">
              {account.entries.slice(0, shown).map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
          ) : (
            <p className="mt-2">
              Записів ще немає. Проведений урок зʼявиться тут сам.
            </p>
          )}
          {account.entries.length > shown && (
            <Button variant="outline" onClick={() => setShown(shown + step)}>
              Показати ще
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
