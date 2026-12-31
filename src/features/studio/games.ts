import { isUuid } from '../../../supabase/functions/invite-user/account.ts'
import { refusalText, signedOutText } from '../../lib/errorText'
import { supabase } from '../../lib/supabase'
import { connectionError } from '../accounts/accounts'
import type { Game, Settings } from './core/game'
import {
  toGame,
  toStored,
  type Draft,
  type StoredQuestion,
} from './editor/draft'

export type SavedGame = {
  id: string
  title: string
  /** Код посилання для учнів. null — посилання вимкнено. */
  linkCode: string | null
  settings: Settings
  questions: StoredQuestion[]
}

type Row = Settings & {
  id: string
  title: string
  link_code: string | null
  studio_sets: { studio_set_versions: { questions: StoredQuestion[] }[] }
}

const fromRow = ({
  id,
  title,
  link_code,
  studio_sets,
  ...row
}: Row): SavedGame => ({
  id,
  title,
  linkCode: link_code,
  settings: {
    speed: row.speed,
    lives: row.lives,
    hints: row.hints,
    explanations: row.explanations,
  },
  questions: studio_sets.studio_set_versions[0].questions,
})

/** Ігри викладача з останньою версією завдань. null — не вдалося завантажити. */
export async function fetchGames(id?: string) {
  let query = supabase
    ?.from('studio_games')
    .select(
      'id, title, link_code, speed, lives, hints, explanations, studio_sets!inner(studio_set_versions(questions))',
    )
    .is('archived_at', null)
    .order('updated_at', { ascending: false })
    .order('number', {
      referencedTable: 'studio_sets.studio_set_versions',
      ascending: false,
    })
    .limit(1, { referencedTable: 'studio_sets.studio_set_versions' })
  if (id) query = query?.eq('id', id)
  const answer = await query
  return answer && !answer.error
    ? (answer.data as unknown as Row[]).map(fromRow)
    : null
}

async function request(name: string, params: object) {
  const answer = await supabase?.rpc(name, params)
  if (!answer) return { error: connectionError }
  if (!answer.error) return { data: answer.data as unknown }
  // Без коду — сервер не відповів.
  return {
    error: answer.error.code
      ? refusalText(answer.error.message, signedOutText)
      : connectionError,
  }
}

/** Повертає текст помилки або undefined, якщо все вдалося. */
const call = async (name: string, params: object) =>
  (await request(name, params)).error

export const saveGame = (id: string, draft: Draft) =>
  call('save_studio_game', {
    p_id: id,
    p_title: draft.title.trim(),
    p_questions: toStored(draft),
    p_speed: draft.settings.speed,
    p_lives: draft.settings.lives,
    p_hints: draft.settings.hints,
    p_explanations: draft.settings.explanations,
  })

export const copyGame = (id: string, newId: string) =>
  call('copy_studio_game', { p_id: id, p_new_id: newId })

export const archiveGame = (id: string) =>
  call('archive_studio_game', { p_id: id })

export async function openLink(id: string) {
  const { data, error } = await request('open_studio_link', { p_id: id })
  return { code: data as string | undefined, error }
}

export const closeLink = (id: string) => call('close_studio_link', { p_id: id })

/** Гра для гостя за посиланням. null — не вдалося завантажити. */
export async function fetchSharedGame(
  code: string,
): Promise<Game | 'missing' | null> {
  if (!isUuid(code)) return 'missing'
  const answer = await supabase?.rpc('shared_studio_game', { p_code: code })
  if (!answer || answer.error) return null
  const game = answer.data as Pick<
    SavedGame,
    'title' | 'settings' | 'questions'
  > | null
  return game ? toGame(game.title, game.settings, game.questions) : 'missing'
}
