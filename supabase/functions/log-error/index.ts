import { createClient } from '@supabase/supabase-js'
import { handleLogError } from './handler.ts'

function env(name: string) {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Немає змінної ${name}`)
  return value
}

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
  handleLogError(request, {
    async findUser(token) {
      const { data, error } = await supabase.auth.getUser(token)
      return error ? null : data.user.id
    },

    async saveError(record, userId, ip) {
      const { error } = await supabase.rpc('log_error', {
        p_ip_hash: await hashIp(ip),
        p_user_id: userId,
        p_kind: record.kind,
        p_page: record.page,
        p_version: record.version,
        p_message: record.message,
      })
      if (error) {
        console.error(`log-error: код помилки ${error.code}`)
        throw new Error('log_error')
      }
    },

    logFailure: (what) => console.error(`log-error: збій ${what}`),
  }),
)
