import 'katex/dist/katex.min.css'
import katex from 'katex'

/** KaTeX сам екранує текст, а посилання, картинки й HTML у формулах вимкнено. */
export const renderFormula = (latex: string) =>
  katex.renderToString(latex, {
    // Для зчитувача є звичайний текст: MathText.
    output: 'html',
    throwOnError: false,
    errorColor: 'currentColor',
    strict: 'ignore',
    trust: false,
    maxExpand: 100,
    maxSize: 5,
  })

/** Чи KaTeX розуміє запис. Без цього учень побачив би сам код. */
export function isFormula(latex: string) {
  try {
    katex.renderToString(latex, {
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      maxExpand: 100,
      maxSize: 5,
    })
    return true
  } catch {
    return false
  }
}
