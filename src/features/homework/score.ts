type Attempt = {
  number: number
  score: number | null
  reviewed_at: string | null
}
type Work = { status: string; submission_attempts: Attempt[] }

/** Остання спроба: лише її оцінка чинна. */
export const lastAttempt = <T extends { number: number }>(attempts: T[]) =>
  attempts.reduce<T | undefined>(
    (last, next) => (last && last.number > next.number ? last : next),
    undefined,
  )

/**
 * Середня за перевіреними роботами: одна чинна оцінка на роботу, один знак
 * після коми. null — оцінок ще немає.
 */
export function averageScore(works: Work[]) {
  const scores = works.flatMap((work) => {
    if (work.status !== 'reviewed') return []
    return lastAttempt(work.submission_attempts)?.score ?? []
  })
  if (!scores.length) return null
  const sum = scores.reduce((total, score) => total + score, 0)
  return Math.round((sum * 10) / scores.length) / 10
}

/** «84,5» */
export const formatScore = (score: number) =>
  score.toLocaleString('uk-UA', { maximumFractionDigits: 1 })

/** Нещодавно перевірені — зверху. */
export const byReviewDate = <T extends Work>(works: T[]) =>
  [...works].sort((a, b) => reviewedAt(b) - reviewedAt(a))

const reviewedAt = (work: Work) =>
  Date.parse(lastAttempt(work.submission_attempts)?.reviewed_at ?? '') || 0

/** Ціле число від 0 до 100 з поля форми, інакше null. */
export function parseScore(text: string) {
  if (!/^\d{1,3}$/.test(text.trim())) return null
  const score = Number(text)
  return score <= 100 ? score : null
}
