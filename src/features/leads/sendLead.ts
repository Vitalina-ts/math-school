import { FunctionsHttpError } from '@supabase/supabase-js'
import type {
  LeadErrors,
  LeadField,
} from '../../../supabase/functions/create-lead/lead.ts'
import { supabase } from '../../lib/supabase'

export type LeadForm = Partial<Record<LeadField, string | boolean>>

export type SendResult =
  | { status: 'sent' }
  | { status: 'invalid'; errors: LeadErrors }
  | { status: 'human' | 'limited' | 'failed' }

export async function sendLead(
  lead: LeadForm,
  turnstileToken: string,
): Promise<SendResult> {
  if (!supabase) return { status: 'failed' }
  const { error } = await supabase.functions.invoke('create-lead', {
    body: { ...lead, turnstileToken },
    timeout: 20_000,
  })
  if (!error) return { status: 'sent' }
  if (!(error instanceof FunctionsHttpError)) return { status: 'failed' }

  const body = await (error.context as Response).json().catch(() => null)
  if (body?.error === 'human' || body?.error === 'limited') {
    return { status: body.error }
  }
  if (body?.error === 'invalid' && body.fields) {
    return { status: 'invalid', errors: body.fields }
  }
  return { status: 'failed' }
}
