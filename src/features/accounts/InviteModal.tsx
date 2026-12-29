import { useId, useState, type FormEvent } from 'react'
import {
  parseAccount,
  type AccountErrors,
  type AccountField,
} from '../../../supabase/functions/invite-user/account.ts'
import { Button } from '../../components/ui/Button'
import { Checkbox, Select, TextField } from '../../components/ui/Field'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import type { Lead } from '../admin-leads/leadsContext'
import { FormMessage } from '../auth/FormMessage'
import { inviteAccount, type Teacher } from './accounts'
import { fieldMessage, splitName } from './accountText'

/** Порядок полів на екрані: фокус переходить до першої помилки. */
const fieldOrder: AccountField[] = [
  'firstName',
  'lastName',
  'email',
  'grade',
  'phone',
  'contact',
  'telegram',
  'format',
  'teacherId',
  'consent',
]

type Props = {
  open: boolean
  onClose: () => void
  onInvited: () => void
} & (
  | { role: 'teacher' }
  // Без заявки поля порожні.
  | { role: 'student'; lead?: Lead; teachers: Teacher[] | null }
)

/** Вікно не зникає зі сторінки, коли його закрито, тож введене лишається. */
export function InviteModal({ open, onClose, onInvited, ...props }: Props) {
  const formId = useId()
  const showToast = useToast()
  const isStudent = props.role === 'student'
  const lead = props.role === 'student' ? props.lead : undefined
  const [errors, setErrors] = useState<AccountErrors>({})
  const [message, setMessage] = useState<string>()
  const [sending, setSending] = useState(false)
  const [format, setFormat] = useState<string>(lead?.format ?? '')

  function showErrors(form: HTMLFormElement, found: AccountErrors) {
    setErrors(found)
    const first = fieldOrder.find((field) => found[field])
    const field =
      first && form.elements.namedItem(first === 'contact' ? 'phone' : first)
    if (field instanceof HTMLElement) field.focus()
    else setMessage('Не вдалося створити акаунт. Оновіть сторінку.')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const input = {
      ...Object.fromEntries(data),
      role: props.role,
      consent: data.has('consent'),
      leadId: lead?.id,
    }
    setMessage(undefined)
    const { account, errors: found } = parseAccount(input)
    if (!account) return showErrors(form, found)

    setErrors({})
    setSending(true)
    const result = await inviteAccount(input)
    setSending(false)
    if (result.ok) {
      form.reset()
      setFormat(lead?.format ?? '')
      showToast(`Запрошення надіслано на ${account.email}`)
      onClose()
      onInvited()
    } else if (result.fields) showErrors(form, result.fields)
    else setMessage(result.message)
  }

  const error = (field: AccountField) => fieldMessage(errors, field)
  const name = lead && splitName(lead.name)
  const activeTeachers =
    props.role === 'student'
      ? props.teachers?.filter((teacher) => teacher.is_active)
      : undefined

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        lead
          ? 'Створити акаунт учня'
          : isStudent
            ? 'Додати учня'
            : 'Запросити викладача'
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={sending}>
            Надіслати запрошення
          </Button>
          <Button variant="outline" onClick={onClose}>
            Скасувати
          </Button>
        </>
      }
    >
      <form
        id={formId}
        method="post"
        noValidate
        autoComplete="off"
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5"
      >
        <p>
          {lead
            ? 'Перевірте імʼя та контакти: заявку могли заповнити батьки. Учень отримає лист і сам задасть пароль.'
            : isStudent
              ? 'Учень отримає лист і сам задасть пароль. Якщо є заявка цього учня, створіть акаунт із неї в розділі «Заявки».'
              : 'Викладач отримає лист і сам задасть пароль.'}
        </p>
        <TextField
          label="Імʼя"
          name="firstName"
          defaultValue={name?.firstName}
          required
          error={error('firstName')}
        />
        <TextField
          label="Прізвище"
          name="lastName"
          defaultValue={name?.lastName}
          required
          error={error('lastName')}
        />
        <TextField
          label="Пошта"
          name="email"
          type="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@example.com"
          required
          error={error('email')}
        />
        {isStudent && (
          <>
            <Select
              label="Клас"
              name="grade"
              defaultValue={lead?.grade ?? ''}
              required
              error={error('grade')}
            >
              <option value="">Виберіть клас</option>
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </Select>
            <TextField
              label="Телефон"
              name="phone"
              type="tel"
              defaultValue={lead?.phone ?? ''}
              hint="Потрібен телефон або Telegram"
              error={error('phone') ?? error('contact')}
            />
            <TextField
              label="Telegram"
              name="telegram"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="@nick"
              defaultValue={lead?.telegram ?? ''}
              error={error('telegram')}
            />
            <Select
              label="Формат"
              name="format"
              value={format}
              onChange={(event) => setFormat(event.target.value)}
              required
              hint={
                format === 'group'
                  ? 'До групи учня додають окремо, після створення акаунта'
                  : undefined
              }
              error={error('format')}
            >
              <option value="">Виберіть формат</option>
              <option value="individual">Індивідуально</option>
              <option value="group">У групі</option>
            </Select>
            {format === 'individual' && (
              <Select
                label="Викладач"
                name="teacherId"
                defaultValue=""
                required
                error={error('teacherId')}
                hint={
                  props.role === 'student' && props.teachers === null
                    ? 'Не вдалося завантажити викладачів. Закрийте вікно й відкрийте ще раз.'
                    : activeTeachers?.length === 0
                      ? 'Спершу запросіть викладача в розділі «Викладачі»'
                      : undefined
                }
              >
                <option value="">Виберіть викладача</option>
                {activeTeachers?.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.first_name} {teacher.last_name}
                  </option>
                ))}
              </Select>
            )}
            <Checkbox
              label="Батьки дали згоду на створення акаунта"
              name="consent"
              required
              error={error('consent')}
            />
          </>
        )}
        <FormMessage error={message} />
      </form>
    </Modal>
  )
}
