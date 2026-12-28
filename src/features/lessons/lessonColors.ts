const defaultColor = '#e0e5fb' // soft
const ink = '#161a3a'
const cancelledText = '#4d5376' // dim

const channels = (hex: string) =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))

/** Відносна яскравість за WCAG. */
function luminance(hex: string) {
  const [red, green, blue] = channels(hex).map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

export function contrast(first: string, second: string) {
  const [dark, light] = [luminance(first), luminance(second)].sort(
    (a, b) => a - b,
  )
  return (light + 0.05) / (dark + 0.05)
}

/** Майже білий відтінок того самого кольору. */
const fade = (hex: string) =>
  '#' +
  channels(hex)
    .map((channel) => Math.round(255 - (255 - channel) * 0.25))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')

/**
 * Колір уроку й тексту на ньому. У базі колір — довільний текст, тож
 * незрозумілий замінюємо на звичайний, а текст беремо контрастніший.
 */
export function lessonColors(color: string | null, cancelled: boolean) {
  const known = color && /^#[0-9a-f]{6}$/i.test(color) ? color : defaultColor
  if (cancelled) return { background: fade(known), text: cancelledText }
  const text =
    contrast(known, ink) >= contrast(known, '#ffffff') ? ink : '#ffffff'
  return { background: known, text }
}
