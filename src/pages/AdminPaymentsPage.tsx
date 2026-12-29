import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { TextArea } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { Table, type Column } from '../components/ui/Table'
import { Tabs } from '../components/ui/Tabs'
import { useToast } from '../components/ui/Toast'
import { FormMessage } from '../features/auth/FormMessage'
import { PaymentForm } from '../features/payments/PaymentForm'
import {
  formatMoney,
  formatMonth,
  kindNames,
  readMonth,
  shiftMonth,
  shortDay,
  type Overview,
  type Package,
  type Payment,
  type StudentMoney,
} from '../features/payments/payments'
import { cancelPayment, fetchPayments } from '../features/payments/paymentsApi'
import { toKyivFields } from '../lib/dates'

const tabIds = ['all', 'debts', 'packages']

function StudentLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      to={`/admin/students/${id}`}
      className="inline-flex min-h-11 items-center text-blue underline underline-offset-4"
    >
      {name}
    </Link>
  )
}

const balanceColumns = (label: string): Column<StudentMoney>[] => [
  { id: 'name', label: 'Учень', cell: StudentLink },
  {
    id: 'balance',
    label,
    cell: ({ balance }) => (
      <span className="font-bold">{formatMoney(Math.abs(balance))}</span>
    ),
  },
  {
    id: 'price',
    label: 'Ціна уроку',
    cell: ({ lesson_price }) => formatMoney(lesson_price),
  },
]
const debtColumns = balanceColumns('Борг')
const advanceColumns = balanceColumns('Аванс')

const packageColumns: Column<Package>[] = [
  {
    id: 'name',
    label: 'Учень',
    cell: ({ student_id, name }) => <StudentLink id={student_id} name={name} />,
  },
  {
    id: 'left',
    label: 'Лишилося занять',
    cell: ({ lessons, lessons_left }) => `${lessons_left} із ${lessons}`,
  },
  {
    id: 'amount',
    label: 'Ціна пакета',
    cell: ({ amount }) => formatMoney(amount),
  },
  {
    id: 'date',
    label: 'Дата',
    cell: ({ charged_on }) => shortDay(charged_on),
  },
]

function Total({
  label,
  amount,
  note,
}: {
  label: string
  amount: number
  note?: string
}) {
  return (
    <div className="rounded-14 border-2 border-line bg-white p-5">
      <dt className="text-label">{label}</dt>
      <dd className="mt-1 font-heading text-h3">{formatMoney(amount)}</dd>
      {note && <dd className="mt-1 text-label">{note}</dd>}
    </div>
  )
}

export function AdminPaymentsPage() {
  const today = toKyivFields(new Date()).date
  const [params, setParams] = useSearchParams()
  const month = readMonth(params.get('month'), today)
  const asked = params.get('tab') ?? ''
  const tab = tabIds.includes(asked) ? asked : 'all'

  const heading = useRef<HTMLHeadingElement>(null)
  const reasonForm = useId()
  const toast = useToast()
  // Місяць памʼятаємо разом із відповіддю: чужих сум не показуємо.
  const [loaded, setLoaded] = useState<{
    month: string
    data: Overview | null
  }>()
  const [attempt, setAttempt] = useState(0)
  const [adding, setAdding] = useState(false)
  const [cancelling, setCancelling] = useState<Payment>()
  const [busy, setBusy] = useState(false)
  const [reasonError, setReasonError] = useState<string>()
  const [error, setError] = useState<string>()
  const [finished, setFinished] = useState(0)

  useEffect(() => {
    let current = true
    void fetchPayments(month).then((data) => {
      if (current) setLoaded({ month, data })
    })
    return () => {
      current = false
    }
  }, [month, attempt])

  // Кнопки «Скасувати» в рядку вже немає, тож фокус повертаємо на заголовок.
  useEffect(() => {
    if (finished) heading.current?.focus()
  }, [finished])

  const reload = () => setAttempt((count) => count + 1)
  const data = loaded?.month === month ? loaded.data : undefined

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(window.location.search)
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: true })
  }
  const openMonth = (next: string) =>
    setParam('month', next === today.slice(0, 7) ? '' : next)

  async function handleCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !cancelling) return
    const field = event.currentTarget.elements.namedItem('reason')
    if (!(field instanceof HTMLTextAreaElement)) return
    const reason = field.value.trim()
    setError(undefined)
    if (!reason) {
      setReasonError('Напишіть, чому скасовуєте')
      field.focus()
      return
    }
    setReasonError(undefined)
    setBusy(true)
    const failure = await cancelPayment(cancelling.id, reason)
    setBusy(false)
    if (failure) return setError(failure)
    setCancelling(undefined)
    setFinished(finished + 1)
    toast('Платіж скасовано')
    reload()
  }

  const paymentColumns: Column<Payment>[] = [
    {
      id: 'name',
      label: 'Учень',
      cell: ({ name, note, cancel_reason }) => (
        <>
          {name}
          {note && <span className="block font-normal text-dim">{note}</span>}
          {cancel_reason && (
            <span className="block font-normal">
              Причина скасування: {cancel_reason}
            </span>
          )}
        </>
      ),
    },
    { id: 'date', label: 'Дата', cell: ({ paid_on }) => shortDay(paid_on) },
    { id: 'kind', label: 'За що', cell: ({ kind }) => kindNames[kind] },
    {
      id: 'amount',
      label: 'Сума',
      cell: ({ kind, amount, cancel_reason }) => (
        <span className={cancel_reason ? 'line-through' : 'font-bold'}>
          {kind === 'refund' && '−'}
          {formatMoney(amount)}
        </span>
      ),
    },
    {
      id: 'actions',
      label: 'Дії',
      cell: (payment) =>
        payment.cancel_reason ? (
          <Badge tone="line">Скасовано</Badge>
        ) : (
          <Button
            variant="outline"
            aria-label={`Скасувати платіж: ${payment.name}, ${formatMoney(payment.amount)}, ${shortDay(payment.paid_on)}`}
            onClick={() => {
              setError(undefined)
              setReasonError(undefined)
              setCancelling(payment)
            }}
          >
            Скасувати
          </Button>
        ),
    },
  ]

  const debtors = data?.students.filter(({ balance }) => balance < 0) ?? []
  const advances = data?.students.filter(({ balance }) => balance > 0) ?? []

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={heading} tabIndex={-1} className="font-heading text-h2">
          Оплати
        </h1>
        {data && data.students.length > 0 && (
          <Button onClick={() => setAdding(true)}>Новий платіж</Button>
        )}
      </div>
      <nav
        aria-label="Місяць"
        className="mt-5 flex flex-wrap items-center gap-3"
      >
        <Button
          variant="outline"
          aria-label="Попередній місяць"
          onClick={() => openMonth(shiftMonth(month, -1))}
        >
          ←
        </Button>
        <p aria-live="polite" className="font-bold">
          {formatMonth(month)}
        </p>
        <Button
          variant="outline"
          aria-label="Наступний місяць"
          disabled={month >= today.slice(0, 7)}
          onClick={() => openMonth(shiftMonth(month, 1))}
        >
          →
        </Button>
      </nav>
      {data === undefined && (
        <p role="status" className="mt-6">
          Завантажуємо оплати…
        </p>
      )}
      {data === null && (
        <div role="alert" className="mt-6">
          <p className="mb-4">
            Не вдалося завантажити оплати. Перевірте інтернет.
          </p>
          <Button
            onClick={() => {
              setLoaded(undefined)
              reload()
            }}
          >
            Спробувати ще раз
          </Button>
        </div>
      )}
      {data && (
        <>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            <Total
              label="Надійшло за місяць"
              amount={data.received}
              note={
                data.refunded
                  ? `Повернено: ${formatMoney(data.refunded)}`
                  : undefined
              }
            />
            <Total label="Борги на сьогодні" amount={data.debts} />
            <Total label="Аванси на сьогодні" amount={data.advances} />
          </dl>
          <div className="mt-6">
            <Tabs
              label="Оплати"
              selected={tab}
              onSelect={(id) => setParam('tab', id === 'all' ? '' : id)}
              tabs={[
                {
                  id: 'all',
                  label: 'Усі',
                  content: data.payments.length ? (
                    <Table
                      label="Платежі"
                      columns={paymentColumns}
                      rows={data.payments}
                      rowKey={({ id }) => id}
                    />
                  ) : (
                    <p>
                      {data.students.length
                        ? 'Платежів за цей місяць немає.'
                        : 'Учнів ще немає. Спершу додайте учня.'}
                    </p>
                  ),
                },
                {
                  id: 'debts',
                  label: 'Борги',
                  content: (
                    <>
                      {debtors.length ? (
                        <Table
                          label="Борги"
                          columns={debtColumns}
                          rows={debtors}
                          rowKey={({ id }) => id}
                        />
                      ) : (
                        <p>Боргів немає.</p>
                      )}
                      {advances.length > 0 && (
                        <>
                          <h2 className="mt-6 mb-3 font-heading text-h3">
                            Аванси
                          </h2>
                          <Table
                            label="Аванси"
                            columns={advanceColumns}
                            rows={advances}
                            rowKey={({ id }) => id}
                          />
                        </>
                      )}
                    </>
                  ),
                },
                {
                  id: 'packages',
                  label: 'Пакети',
                  content: data.packages.length ? (
                    <Table
                      label="Пакети"
                      columns={packageColumns}
                      rows={data.packages}
                      rowKey={({ id }) => id}
                    />
                  ) : (
                    <p>Пакетів із заняттями, що лишилися, немає.</p>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}
      <PaymentForm
        open={adding}
        students={data?.students ?? []}
        packages={data?.packages ?? []}
        today={today}
        onClose={() => setAdding(false)}
        onSaved={reload}
      />
      <Modal
        open={!!cancelling}
        title="Скасувати платіж?"
        onClose={() => {
          if (!busy) setCancelling(undefined)
        }}
        actions={
          <>
            <Button
              type="submit"
              form={reasonForm}
              variant="danger"
              loading={busy}
            >
              Скасувати платіж
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setCancelling(undefined)}
            >
              Залишити
            </Button>
          </>
        }
      >
        {cancelling && (
          <>
            <p className="font-bold wrap-anywhere">
              {cancelling.name}, {formatMoney(cancelling.amount)},{' '}
              {shortDay(cancelling.paid_on)}
            </p>
            <p className="mt-2 mb-4">
              Платіж лишиться у списку, але не враховуватиметься.
              {cancelling.kind === 'package' &&
                ' Пакет, який він відкрив, теж скасується.'}
            </p>
            <form
              id={reasonForm}
              noValidate
              onSubmit={(event) => void handleCancel(event)}
              className="space-y-3"
            >
              <TextArea
                label="Причина"
                name="reason"
                required
                maxLength={500}
                rows={3}
                error={reasonError}
              />
              <FormMessage error={error} />
            </form>
          </>
        )}
      </Modal>
    </>
  )
}
