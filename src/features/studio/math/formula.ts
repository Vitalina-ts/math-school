import 'katex/dist/katex.min.css'
import katex from 'katex'

/** KaTeX сам екранує текст, а посилання, картинки й HTML у формулах вимкнено. */
export const renderFormula = (latex: string) =>
  katex.renderToString(latex, {
    throwOnError: false,
    errorColor: 'currentColor',
    strict: 'ignore',
    trust: false,
    maxExpand: 100,
    maxSize: 5,
  })
