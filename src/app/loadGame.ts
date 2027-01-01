import { toGame } from '../authoring/model'
import type { Repository } from '../authoring/repository'
import { loadExample, type LoadGame } from '../data/games'
import { findTemplate, templates } from '../templates/registry'

/**
 * Приклад або, для старих посилань, власна гра. Власні ігри мають окрему адресу
 * /play/my/…: там номер прикладу їх не перекриє.
 */
export const orExample =
  (own: LoadGame): LoadGame =>
  async (code) =>
    (await loadExample(code)) ?? own(code)

/**
 * Власна гра. Недописану чи зіпсовану гру не запускаємо:
 * готовність перевіряємо щоразу, бо набір могли змінити деінде.
 */
export const loadOwn =
  (repository: Repository): LoadGame =>
  async (code) => {
    // Сховище заборонене — отже, власних ігор тут немає.
    const own = await repository.getGame(code).catch(() => undefined)
    if (!own) return
    const [problems, { loadTools }] = await Promise.all([
      import('../authoring/problems'),
      import('../math/tools'),
    ])
    const game = toGame(own, findTemplate(own.game.template))
    const tools = await loadTools(
      game.questions.flatMap(
        ({ text, options, hint = '', explanation = '' }) => [
          text,
          hint,
          explanation,
          ...options.map((option) => option.text),
        ],
      ),
    )
    const reasons = problems
      .errorsOnly(problems.gameProblems(own, templates, tools))
      .map((problem) => problems.describe(problem, own.set))
    return reasons.length ? { reasons, edit: `/teach/games/${code}` } : game
  }
