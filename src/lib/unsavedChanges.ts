import { useEffect } from 'react'
import { useBlocker } from 'react-router'

let unsaved = false

/** Чи є на сторінці незбережений текст. Для дій, які не є переходом: вихід. */
export const hasUnsavedChanges = () => unsaved

/**
 * Зупиняє перехід на іншу сторінку, доки є незбережене. Вікно із запитанням
 * показує сторінка, а про закриття вкладки попереджає сам браузер.
 */
export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    unsaved = true
    window.addEventListener('beforeunload', warn)
    return () => {
      unsaved = false
      window.removeEventListener('beforeunload', warn)
    }
  }, [dirty])

  return useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  )
}
