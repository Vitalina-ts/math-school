import { createClient } from '@supabase/supabase-js'
import { handleCreateLead } from './handler.ts'

function env(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Немає змінної ${name}`)
  return value
}

// Без секретного ключа Turnstile функція не запускається, а не пропускає всіх.
const turnstileSecret = env('TURNSTILE_SECRET_KEY')
// Нові проєкти Supabase мають SUPABASE_SECRET_KEYS, старі — service_role.
const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')
const secretKey: string = secretKeys.default ?? env('SUPABASE_SERVICE_ROLE_KEY')

const supabase = createClient(env('SUPABASE_URL'), secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const encoder = new TextEncoder()
const hashKey = await crypto.subtle.importKey(
  'raw',
  encoder.encode(secretKey),
  { name: 'HMAC', hash: 'SHA-256' },
  false,
  ['sign'],
)

async function hashIp(ip: string | null) {
  const hash = await crypto.subtle.sign(
    'HMAC',
    hashKey,
    encoder.encode(ip ?? 'unknown'),
  )
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

Deno.serve((request) =>
  handleCreateLead(request, {
    async verifyHuman(token, ip) {
      const response = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            secret: turnstileSecret,
            response: token,
            ...(ip && { remoteip: ip }),
          }),
          signal: AbortSignal.timeout(10_000),
        },
      )
      if (response.status >= 500) throw new Error('siteverify')
      return (await response.json()).success === true
    },

    async saveLead(lead, ip) {
      const { data, error } = await supabase.rpc('create_lead', {
        p_id: lead.id,
        p_ip_hash: await hashIp(ip),
        p_name: lead.name,
        p_grade: lead.grade,
        p_goal: lead.goal,
        p_format: lead.format,
        p_phone: lead.phone,
        p_telegram: lead.telegram,
        p_comment: lead.comment,
      })
      if (error) {
        // Лише код: текст помилки бази може містити дані заявки.
        console.error(`create-lead: код помилки ${error.code}`)
        throw new Error('create_lead')
      }
      return data
    },

    logFailure: (what) => console.error(`create-lead: збій ${what}`),
  }),
)
