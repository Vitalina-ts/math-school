import { hasMath, parseMath } from './parseMath'

type Box = { width: number; height: number; font: number }

/** Перевірки формул і місця під текст. Важке завантажує лише за потреби. */
export type MathTools = {
  formulaOk: (text: string) => boolean
  fits: (text: string, box: Box) => boolean
}

type Formula = typeof import('./formula')
let formula: Formula | undefined

const remember = <T>(work: (key: string) => T) => {
  const known = new Map<string, T>()
  return (key: string) => {
    if (!known.has(key)) known.set(key, work(key))
    return known.get(key) as T
  }
}

let tools: MathTools | undefined
let fontsReady: Promise<unknown> | undefined

/** Міряє так само, як показує MathText: ті самі шрифти й перенесення. */
function measure(text: string, { width, height, font }: Box) {
  const box = document.createElement('div')
  box.inert = true
  box.className =
    'fixed top-0 -left-[9999px] text-center font-sans leading-tight font-semibold wrap-anywhere'
  box.style.width = `${width}px`
  box.style.fontSize = `${font}px`
  for (const { kind, value } of parseMath(text)) {
    const part = document.createElement('span')
    if (kind === 'text') {
      part.className = 'whitespace-pre-wrap'
      part.textContent = value
    } else if (formula) part.innerHTML = formula.renderFormula(value)
    box.append(part)
  }
  document.body.append(box)
  const fits = box.scrollWidth <= width && box.offsetHeight <= height
  box.remove()
  return fits
}

/**
 * Без інтернету KaTeX може не завантажитися. Тоді формули не перевіряємо:
 * краще пропустити, ніж заборонити справну гру.
 */
export async function loadTools(texts: string[]): Promise<MathTools> {
  if (!formula && texts.some(hasMath)) {
    try {
      formula = await import('./formula')
      // Перевірки без KaTeX були неповні.
      tools = undefined
      fontsReady = undefined
    } catch {
      // Лишаємося без перевірки формул.
    }
  }
  fontsReady ??= Promise.all(
    [
      '600 16px Onest',
      ...(formula
        ? ['16px KaTeX_Main', 'italic 16px KaTeX_Math', '16px KaTeX_AMS']
        : []),
      // Кирилиця лежить в окремому файлі шрифту.
    ].map((font) => document.fonts.load(font, 'aЯ1√')),
  ).catch(() => undefined)
  await fontsReady

  tools ??= {
    formulaOk: remember((text) =>
      parseMath(text).every(
        ({ kind, value }) =>
          kind === 'text' || !formula || formula.isFormula(value),
      ),
    ),
    fits: (() => {
      const check = remember((key) => {
        const { text, ...box } = JSON.parse(key) as Box & { text: string }
        return measure(text, box)
      })
      return (text, { width, height, font }) =>
        // Кілька літер вміщаються всюди: великий список міряти довго.
        (text.length <= 4 && !hasMath(text)) ||
        (!formula && hasMath(text)) ||
        check(JSON.stringify({ text, width, height, font }))
    })(),
  }
  return tools
}
