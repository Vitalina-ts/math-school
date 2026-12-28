import { createClient } from '@supabase/supabase-js'
import { handleInviteUser } from './handler.ts'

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
const { admin } = supabase.auth

/** Лише код: текст помилки може містити пошту або імʼя. */
function fail(step: string, error: { code?: string; status?: number }): never {
  console.error(`invite-user: ${step}, код ${error.code ?? error.status}`)
  throw new Error(step)
}

Deno.serve((request) =>
  handleInviteUser(request, {
    async isAdmin(token) {
      const { data, error } = await supabase.auth.getUser(token)
      if (error) {
        if (error.status && error.status < 500) return null
        fail('getUser', error)
      }
      // Роль — з бази, а не з токена.
      const profile = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', data.user.id)
        .maybeSingle()
      if (profile.error) fail('profile', profile.error)
      return profile.data?.role === 'admin' && profile.data.is_active
    },

    async createUser(email) {
      const { data, error } = await admin.createUser({ email })
      if (error?.code === 'email_exists') return null
      if (error) fail('createUser', error)
      return data.user.id
    },

    async saveAccount(id, account) {
      const { data, error } = await supabase.rpc('create_account', {
        p_id: id,
        p_role: account.role,
        p_first_name: account.firstName,
        p_last_name: account.lastName,
        ...(account.role === 'student' && {
          p_grade: account.grade,
          p_phone: account.phone,
          p_telegram: account.telegram,
          p_format: account.format,
          p_teacher_id: account.teacherId,
          p_lead_id: account.leadId,
        }),
      })
      if (error) fail('create_account', error)
      return { result: data.result, leadStatus: data.lead_status ?? null }
    },

    async sendInvite(email) {
      const { error } = await admin.inviteUserByEmail(email)
      if (error?.status === 429) return 'limited'
      if (error) fail('inviteUserByEmail', error)
      return 'sent'
    },

    async discardAccount(id, leadStatus) {
      const lead = await supabase.rpc('release_lead', {
        p_student_id: id,
        p_status: leadStatus,
      })
      if (lead.error) fail('release_lead', lead.error)
      const { error } = await admin.deleteUser(id)
      if (error) fail('deleteUser', error)
    },

    async findInvited(id) {
      const profile = await supabase
        .from('profiles')
        .select('id')
        .eq('id', id)
        .in('role', ['teacher', 'student'])
        .eq('is_active', true)
        .maybeSingle()
      if (profile.error) fail('profile', profile.error)
      if (!profile.data) return null
      const { data, error } = await admin.getUserById(id)
      if (error) fail('getUserById', error)
      if (!data.user.email) return null
      return { email: data.user.email, pending: !data.user.email_confirmed_at }
    },

    logFailure: (what) => console.error(`invite-user: збій ${what}`),
  }),
)
