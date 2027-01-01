import { useLayoutEffect, type RefObject } from 'react'

/** Менше не зменшуємо: конструктор не пропускає відповідей, яким цього мало. */
const smallest = 0.4

/**
 * Один розмір літер на всі відповіді, за якого вміщається кожна. Поле гри
 * множить свій розмір на --fit, місце під текст позначає data-fit.
 */
export function useFit(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const tooBig = () =>
      [...root.querySelectorAll<HTMLElement>('[data-fit]')].some((box) => {
        const text = box.firstElementChild as HTMLElement | null
        return (
          text &&
          (text.offsetHeight > box.clientHeight + 1 ||
            box.scrollWidth > box.clientWidth + 1)
        )
      })
    const watched = new WeakSet<Element>()
    const fit = () => {
      // Місце під відповідь отримує свій розмір пізніше за все поле.
      for (const box of root.querySelectorAll('[data-fit]')) {
        if (watched.has(box)) continue
        watched.add(box)
        size.observe(box)
      }
      for (let scale = 1; scale >= smallest; scale -= 0.05) {
        root.style.setProperty('--fit', scale.toFixed(2))
        if (!tooBig()) return
      }
    }
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    }
    // Поворот екрана, KaTeX, що довантажився, і шрифти.
    const size = new ResizeObserver(later)
    size.observe(root)
    fit()
    const content = new MutationObserver(later)
    content.observe(root, { childList: true, subtree: true })
    // Шрифт формул завантажується вже після їх появи й ширший за запасний.
    document.fonts.addEventListener('loadingdone', later)
    void document.fonts.ready.then(later)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      content.disconnect()
      document.fonts.removeEventListener('loadingdone', later)
    }
  }, [ref, key])
}
