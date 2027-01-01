/**
 * Простий запис формул, щоб викладач не вчив LaTeX: {1/2}, x^2, a_1, √(x+1).
 * Складніше можна записати між знаками $…$ мовою LaTeX.
 * Текст без таких знаків лишається звичайним текстом.
 */

export type MathPart = { kind: 'text' | 'math'; value: string }

/** Одне слово з розділовими знаками й пропуском після нього. */
const word = /^[А-Яа-яІіЇїЄєҐґ]+(?:['’ʼ-][А-Яа-яІіЇїЄєҐґ]+)*[,.!?:;]*\s*/
const simpleGroup = /^(?:[-−]?\d+(?:[.,]\d+)?|[-−]?[A-Za-zА-Яа-яІіЇїЄєҐґα-ω])/

const pairs: Record<string, string> = { '(': ')', '{': '}' }

/** Де закривається дужка, з якої починається текст. -1 — ніде. */
function closing(text: string) {
  const open = text[0]
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === open) depth++
    if (text[i] === pairs[open] && --depth === 0) return i
  }
  return -1
}

/** Знак / поза дужками: він ділить чисельник і знаменник. */
function slash(text: string) {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if ('({'.includes(text[i])) depth++
    if (')}'.includes(text[i])) depth--
    if (text[i] === '/' && depth === 0) return i
  }
  return -1
}

const special: Record<string, string> = {
  '\\': '\\backslash ',
  '{': '\\{',
  '}': '\\}',
  '%': '\\%',
  '#': '\\#',
  '&': '\\&',
  $: '\\$',
  '~': '\\sim ',
  '^': '\\wedge ',
  _: '\\_',
  '√': '\\surd ',
  // Інакше KaTeX притуляє знак питання до «=».
  '?': '{?}',
}

/** Формула на початку тексту: скільки знаків займає і що це мовою LaTeX. */
function markup(text: string): { length: number; latex: string } | undefined {
  if (text[0] === '{') {
    const end = closing(text)
    const inside = text.slice(1, end)
    const middle = slash(inside)
    if (end < 0 || middle < 0) return
    const [top, bottom] = [inside.slice(0, middle), inside.slice(middle + 1)]
    if (!top.trim() || !bottom.trim()) return
    return {
      length: end + 1,
      latex: `\\frac{${toLatex(top)}}{${toLatex(bottom)}}`,
    }
  }
  const command = { '^': '^', _: '_', '√': '\\sqrt' }[text[0]]
  if (!command) return
  const rest = text.slice(1)
  if (rest[0] === '(') {
    const end = closing(rest)
    if (end < 2) return
    return {
      length: end + 2,
      latex: `${command}{${toLatex(rest.slice(1, end))}}`,
    }
  }
  const simple = simpleGroup.exec(rest)?.[0]
  return (
    (simple && {
      length: simple.length + 1,
      latex: `${command}{${toLatex(simple)}}`,
    }) ||
    undefined
  )
}

function plain(text: string) {
  // Десяткова кома без пропуску після неї.
  const decimal = /^\d+,\d+/.exec(text)?.[0]
  if (decimal) {
    return { length: decimal.length, latex: decimal.replace(',', '{,}') }
  }
  return { length: 1, latex: special[text[0]] ?? text[0] }
}

function toLatex(text: string) {
  let latex = ''
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i)
    const words = word.exec(rest)?.[0]
    const next = words
      ? { length: words.length, latex: `\\text{${words}}` }
      : (markup(rest) ?? plain(rest))
    latex += next.latex
    i += next.length
  }
  return latex
}

/** Слова лишаються текстом і переносяться, а між ними — формули. */
function parseSimple(text: string): MathPart[] {
  const parts: MathPart[] = []
  let formula = ''
  let found = false
  const add = (kind: MathPart['kind'], value: string) => {
    const last = parts.at(-1)
    if (kind === 'text' && last?.kind === 'text') last.value += value
    else if (value) parts.push({ kind, value })
  }
  const flush = () => {
    // Пропуски на краях формула зʼїла б.
    const trimmed = formula.trim()
    if (trimmed) {
      add('text', /^\s*/.exec(formula)![0])
      add('math', trimmed)
      add('text', /\s*$/.exec(formula)![0])
    } else add('text', formula)
    formula = ''
  }
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i)
    const words = word.exec(rest)?.[0]
    if (words) {
      flush()
      add('text', words)
      i += words.length
      continue
    }
    const special = markup(rest)
    if (special) found = true
    const next = special ?? plain(rest)
    formula += next.latex
    i += next.length
  }
  flush()
  return found ? parts : text ? [{ kind: 'text', value: text }] : []
}

export function parseMath(text: string): MathPart[] {
  return text
    .split(/(\$[^$]+\$)/)
    .flatMap((piece) =>
      /^\$[^$]+\$$/.test(piece)
        ? [{ kind: 'math' as const, value: piece.slice(1, -1) }]
        : parseSimple(piece),
    )
}

export const hasMath = (text: string) =>
  parseMath(text).some(({ kind }) => kind === 'math')

/** Приблизна довжина того, що видно, без службових знаків. */
export const visibleLength = (text: string) =>
  parseMath(text)
    .map(({ kind, value }) =>
      kind === 'text'
        ? value
        : value.replace(/\\[A-Za-z]+/g, '').replace(/[\\{}^_\s]/g, ''),
    )
    .join('').length

const group = (text: string) =>
  /[\s+\-−×·:⁄]/.test(text.trim()) ? `(${text.trim()})` : text.trim()

/** Формула звичайним рядком для зчитувача екрана: {1/2} — це 1/2. */
export function readable(text: string) {
  return text
    .split(/(\$[^$]+\$)/)
    .map((piece) => {
      if (/^\$[^$]+\$$/.test(piece)) return piece.slice(1, -1)
      let result = piece
      let before
      // Від внутрішніх дробів до зовнішніх. ⁄ — риска, яку вже прочитано.
      do {
        before = result
        result = result.replace(
          /\{([^{}/]+)\/([^{}]+)\}/g,
          (_, top: string, bottom: string) => `${group(top)}⁄${group(bottom)}`,
        )
      } while (result !== before)
      return result.replaceAll('⁄', '/')
    })
    .join('')
}
