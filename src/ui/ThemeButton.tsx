import { useState } from 'react'
import { Icon } from './Icon'

const isDark = () => document.documentElement.classList.contains('dark')

/** Тему до показу сторінки ставить public/theme.js. */
export function ThemeButton() {
  const [dark, setDark] = useState(isDark)

  function toggle() {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('theme', next ? 'dark' : 'light')
    } catch {
      // Сховище заборонено: тема діє до закриття сторінки.
    }
    setDark(next)
  }

  const label = dark ? 'Світла тема' : 'Темна тема'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggle}
      className="grid size-12 cursor-pointer place-items-center rounded-lg outline-navy hover:bg-white/40"
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  )
}
