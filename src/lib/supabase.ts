import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** null, доки змінні середовища не задано: решта сайту має працювати й без бази. */
export const supabase = url && key ? createClient(url, key) : null

/** Для завантаження файлів із показом ходу: клієнт Supabase цього не вміє. */
export const supabaseUrl = url ?? ''
export const supabaseKey = key ?? ''
