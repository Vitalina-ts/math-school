import { useEffect, useState } from 'react'
import type { QuestionSet } from '../authoring/model'
import { hasMath } from '../math/parseMath'
import { loadTools, type MathTools } from '../math/tools'

export const textsOf = (sets: QuestionSet[]) =>
  sets.flatMap(({ questions }) =>
    questions.flatMap(({ text, correct, wrong, hint, explanation }) => [
      text,
      correct,
      ...wrong,
      hint,
      explanation,
    ]),
  )

/** undefined — ще завантажується. KaTeX береться, лише коли є формули. */
export function useTools(sets: QuestionSet[] | undefined) {
  const [tools, setTools] = useState<MathTools>()
  const math = sets && textsOf(sets).some(hasMath)
  useEffect(() => {
    if (math === undefined) return
    let active = true
    void loadTools(math ? ['{1/2}'] : []).then(
      (loaded) => active && setTools(loaded),
    )
    return () => {
      active = false
    }
  }, [math])
  return tools
}
