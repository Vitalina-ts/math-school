import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  limits,
  parseLead,
  type LeadErrors,
  type LeadField,
} from '../../../supabase/functions/create-lead/lead.ts'
import { Button } from '../../components/ui/Button'
import {
  Checkbox,
  Select,
  TextArea,
  TextField,
} from '../../components/ui/Field'
import { home } from '../../content/home'
import { supabase } from '../../lib/supabase'
import { FormMessage } from '../auth/FormMessage'
import { sendLead, type LeadForm as LeadData } from './sendLead'
import { ConnectionError, getTurnstileToken, loadTurnstile } from './turnstile'

const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY
const texts = home.signUp

const grades = Array.from({ length: 12 }, (_, index) => index + 1)

/** У якому порядку поля йдуть на сторінці: фокус дістає перше з помилкою. */
const fieldOrder = [
  'name',
  'grade',
  'goal',
  'format',
  'phone',
  'telegram',
  'comment',
  'consent',
] as const

function readForm(form: HTMLFormElement): LeadData {
  const data = new FormData(form)
  return {
    ...Object.fromEntries(
      fieldOrder.map((field) => [field, String(data.get(field) ?? '')]),
    ),
    consent: data.get('consent') === 'on',
  }
}

function message(field: LeadField, errors: LeadErrors) {
  const problem = errors[field]
  if (!problem) return undefined
  if (problem === 'long') return texts.errors.long
  if (field === 'name') return texts.errors.name
  if (field === 'phone') return texts.errors.phone
  if (field === 'telegram') return texts.errors.telegram
  if (field === 'contact') return texts.errors.contact
  if (field === 'consent') return texts.errors.consent
  return texts.errors.failed
}

export function LeadForm() {
  const [errors, setErrors] = useState<LeadErrors>({})
  const [formError, setFormError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const busy = useRef(false)
  const attempt = useRef({ id: '', data: '' })
  const turnstileBox = useRef<HTMLDivElement>(null)
  const success = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (sent) success.current?.focus()
  }, [sent])

  if (!supabase || !siteKey) return <p>{texts.unavailable}</p>

  if (sent) {
    return (
      <div
        ref={success}
        tabIndex={-1}
        className="rounded-14 bg-white p-5.5 md:p-7"
      >
        <h3 className="text-h3">{texts.sent.title}</h3>
        <p className="mt-2">{texts.sent.text}</p>
      </div>
    )
  }

  function showErrors(form: HTMLFormElement, found: LeadErrors) {
    setErrors(found)
    const first = fieldOrder.find(
      (field) => found[field] || (field === 'phone' && found.contact),
    )
    const control = first && form.elements.namedItem(first)
    if (control instanceof HTMLElement) control.focus()
    else setFormError(texts.errors.failed)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Стан React оновлюється не одразу, а друге натискання може прийти раніше.
    if (busy.current || !turnstileBox.current || !siteKey) return
    const form = event.currentTarget
    const data = readForm(form)

    // Той самий id для повтору тих самих даних: сервер не створить другу заявку.
    const snapshot = JSON.stringify(data)
    if (attempt.current.data !== snapshot) {
      attempt.current = { id: crypto.randomUUID(), data: snapshot }
    }
    const lead = { ...data, id: attempt.current.id }

    setFormError(undefined)
    const { errors: found } = parseLead(lead)
    if (Object.keys(found).length > 0) {
      showErrors(form, found)
      return
    }

    setErrors({})
    if (!navigator.onLine) {
      setFormError(texts.errors.failed)
      return
    }

    setSending(true)
    busy.current = true
    try {
      const token = await getTurnstileToken(turnstileBox.current, siteKey)
      const result = await sendLead(lead, token)
      if (result.status === 'sent') setSent(true)
      else if (result.status === 'invalid') showErrors(form, result.errors)
      else setFormError(texts.errors[result.status])
    } catch (error) {
      setFormError(
        error instanceof ConnectionError
          ? texts.errors.failed
          : texts.errors.human,
      )
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  return (
    <form
      method="post"
      noValidate
      aria-labelledby="zapys-title"
      onSubmit={(event) => void handleSubmit(event)}
      // Скрипт Cloudflare потрібен лише тим, хто заповнює форму.
      onFocus={() => void loadTurnstile().catch(() => undefined)}
      // На жовтому тлі рамки полів темні, як на макеті.
      className="grid gap-x-4 gap-y-5 [--color-bline:var(--color-ink)] sm:grid-cols-2"
    >
      <TextField
        label={texts.fields.name}
        name="name"
        autoComplete="name"
        placeholder={texts.placeholders.name}
        maxLength={limits.name}
        required
        error={message('name', errors)}
      />
      <Select
        label={texts.fields.grade}
        name="grade"
        error={message('grade', errors)}
      >
        <option value="">{texts.notSure}</option>
        {grades.map((grade) => (
          <option key={grade} value={grade}>
            {grade}
          </option>
        ))}
      </Select>
      <TextField
        label={texts.fields.goal}
        name="goal"
        placeholder={texts.placeholders.goal}
        maxLength={limits.goal}
        error={message('goal', errors)}
      />
      <Select
        label={texts.fields.format}
        name="format"
        error={message('format', errors)}
      >
        <option value="">{texts.notSure}</option>
        <option value="individual">{texts.formats.individual}</option>
        <option value="group">{texts.formats.group}</option>
      </Select>
      <TextField
        label={texts.fields.phone}
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder={texts.placeholders.phone}
        maxLength={limits.phone}
        hint={texts.contactHint}
        error={message('phone', errors) ?? message('contact', errors)}
      />
      <TextField
        label={texts.fields.telegram}
        name="telegram"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={texts.placeholders.telegram}
        maxLength={limits.telegram}
        error={message('telegram', errors)}
      />
      <div className="sm:col-span-2">
        <TextArea
          label={texts.fields.comment}
          name="comment"
          maxLength={limits.comment}
          error={message('comment', errors)}
        />
      </div>
      <div className="sm:col-span-2">
        <Checkbox
          label={texts.fields.consent}
          name="consent"
          required
          error={message('consent', errors)}
        />
        {/* У новій вкладці, щоб не втратити заповнену форму. */}
        <Link
          to="/privacy"
          target="_blank"
          className="inline-flex min-h-11 items-center text-label underline underline-offset-4"
        >
          {texts.privacyLink}
        </Link>
      </div>
      <div className="grid gap-3 sm:col-span-2">
        <div ref={turnstileBox} />
        <FormMessage error={formError} />
        <Button type="submit" loading={sending}>
          {texts.button}
        </Button>
      </div>
    </form>
  )
}
