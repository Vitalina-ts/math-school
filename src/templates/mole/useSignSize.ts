import { useLayoutEffect, useState } from 'react'
import { hasMath, visibleLength } from '../../math/parseMath'
import { loadTools } from '../../math/tools'

const most = 28
const least = 13

/** Лише числа: у заголовного шрифту ширина цифр відома. */
const numbersOnly = (texts: string[]) =>
  texts.every((text) => text.length <= 6 && /^[\d\s.,:+−–-]+$/.test(text))

/**
 * Один розмір літер на всі таблички завдання. Рахуємо його за всіма
 * відповідями ще до появи першої: міряти лише видимі не можна, бо розмір
 * стрибав би з кожним кротом, а класти в розмітку сховане — підказка.
 */
export function useSignSize(texts: string[], width: number, height: number) {
  const key = JSON.stringify([texts, width, height])
  const [known, setKnown] = useState({ key: '', size: 0 })
  const numbers = numbersOnly(texts)
  const longest = Math.max(...texts.map(visibleLength))

  useLayoutEffect(() => {
    const [texts, width, height] = JSON.parse(key) as [string[], number, number]
    if (numbersOnly(texts)) return
    let wanted = true
    void loadTools(texts).then(({ fits }) => {
      let size = most
      while (
        size > least &&
        !texts.every((text) => fits(text, { width, height, font: size }))
      )
        size--
      if (wanted) setKnown({ key, size })
    })
    return () => {
      wanted = false
    }
  }, [key])

  if (numbers)
    return {
      numbers,
      size: Math.min(height * 0.55, width / (longest * 0.78), 42),
    }
  if (known.key === key) return { numbers, size: known.size }
  // Доки не виміряли: літера займає близько 0,56 × 1,25 свого розміру.
  const guess = Math.sqrt((width * height) / (longest * 0.85))
  const tall = texts.some(hasMath) ? height * 0.35 : height * 0.6
  return { numbers, size: Math.max(least, Math.min(guess, tall, most)) }
}
