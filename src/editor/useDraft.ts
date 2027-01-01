import { useCallback, useEffect, useRef, useState } from 'react'
import { newId } from '../authoring/model'
import type { DraftKind, DraftStore } from '../authoring/repository'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const delayMs = 500

type Options<T> = {
  drafts: DraftStore
  kind: DraftKind
  id: string
  saved: T
  /** undefined — чернетку пошкоджено. */
  parse: (value: unknown) => T | undefined
}

/**
 * Поточний текст, останній збережений і чернетка в браузері. Чернетка в кожного
 * відкритого редактора своя. Знайдені чужі не чіпаємо, доки людина не вирішить,
 * що робити з кожною.
 */
export function useDraft<T>({ drafts, kind, id, saved, parse }: Options<T>) {
  const [base, setBase] = useState(saved)
  const [value, setValue] = useState(saved)
  const [session] = useState(newId)
  const [others, setOthers] = useState(() =>
    drafts.list(kind, id).flatMap(({ session, at, value }) => {
      const old = parse(value)
      return old && !same(old, saved) ? [{ session, at, value: old }] : []
    }),
  )
  const [decided, setDecided] = useState(false)
  const found = decided ? undefined : others.at(0)
  const [kept, setKept] = useState<'yes' | 'failed'>()
  const dirty = !same(value, base)
  const latest = useRef<{ value: T; dirty: boolean }>(undefined)
  const written = useRef(false)
  /** Відновлена чернетка лежить під старим номером, доки не записано свою. */
  const adopted = useRef<string>(undefined)

  const forget = useCallback(() => {
    if (adopted.current !== undefined) drafts.remove(kind, id, adopted.current)
    adopted.current = undefined
  }, [drafts, kind, id])
  const write = useCallback(() => {
    const now = latest.current
    if (!now?.dirty) return
    written.current = true
    const ok = drafts.put(kind, id, session, now.value)
    if (ok) forget()
    setKept(ok ? 'yes' : 'failed')
  }, [drafts, kind, id, session, forget])
  const clear = useCallback(() => {
    if (latest.current) latest.current = { ...latest.current, dirty: false }
    written.current = false
    drafts.remove(kind, id, session)
    forget()
  }, [drafts, kind, id, session, forget])

  useEffect(() => {
    latest.current = { value, dirty: dirty && !found }
    if (found) return
    if (!dirty) {
      if (written.current) drafts.remove(kind, id, session)
      written.current = false
      return
    }
    const timer = setTimeout(write, delayMs)
    return () => clearTimeout(timer)
  }, [value, dirty, found, drafts, kind, id, session, write])

  // Інша вкладка відкинула цю чернетку, а текст ще на екрані: пишемо знову.
  useEffect(
    () => drafts.onRemoved(kind, id, session, write),
    [drafts, kind, id, session, write],
  )

  // Телефон може закрити сторінку без попередження.
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') write()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', write)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', write)
      write()
    }
  }, [write])

  return {
    value,
    setValue,
    base,
    dirty,
    /** Чи вдалося записати незбережене в браузер. */
    kept: dirty ? kept : undefined,
    found,
    /** Скільки ще чернеток чекає після знайденої. */
    more: others.length - 1,
    /** Решту запропонуємо наступного разу: мовчки їх не стираємо. */
    restore: () => {
      if (!found) return
      adopted.current = found.session
      setValue(found.value)
      setDecided(true)
    },
    /** Стирає лише знайдену. Наступну буде показано одразу. */
    dropFound: () => {
      if (!found) return
      drafts.remove(kind, id, found.session)
      setOthers((now) => now.slice(1))
    },
    /** Відкидає поточні зміни. */
    discard: clear,
    /** Збережено саме submitted; дописане за цей час лишається зміною. */
    markSaved: (submitted: T, stored: T, rebase: (now: T, stored: T) => T) => {
      clear()
      setBase(stored)
      setValue((now) => (same(now, submitted) ? stored : rebase(now, stored)))
    },
  }
}
