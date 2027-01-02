import { useCallback, useEffect, useRef, useState } from 'react'
import { newId } from '../authoring/model'
import type { DraftKind, DraftStore } from '../authoring/repository'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const delayMs = 500

/** writing — текст, який зараз записується: невдовзі саме він буде у сховищі. */
type Now<T> = { value: T; base: T; writing?: T }
const unsaved = <T>({ value, base, writing }: Now<T>) =>
  !same(value, base) || (writing !== undefined && !same(value, writing))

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
  const [shown, show] = useState<Now<T>>({ value: saved, base: saved })
  const { value } = shown
  /** Те саме без очікування на екран: довга дія бачить і щойно дописане. */
  const live = useRef(shown)
  const discarded = useRef(false)
  const commit = useCallback((next: Now<T>) => {
    live.current = next
    show(next)
  }, [])
  const setValue = useCallback(
    (next: T | ((now: T) => T)) => {
      const { value } = live.current
      discarded.current = false
      commit({
        ...live.current,
        value:
          typeof next === 'function' ? (next as (now: T) => T)(value) : next,
      })
    },
    [commit],
  )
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
  const dirty = unsaved(shown)
  const written = useRef(false)
  /** Відновлена чернетка лежить під старим номером, доки не записано свою. */
  const adopted = useRef<string>(undefined)

  const forget = useCallback(() => {
    if (adopted.current !== undefined) drafts.remove(kind, id, adopted.current)
    adopted.current = undefined
  }, [drafts, kind, id])
  const write = useCallback(() => {
    if (discarded.current || !unsaved(live.current)) return
    written.current = true
    const ok = drafts.put(kind, id, session, live.current.value)
    if (ok) forget()
    setKept(ok ? 'yes' : 'failed')
  }, [drafts, kind, id, session, forget])
  const clear = useCallback(() => {
    written.current = false
    drafts.remove(kind, id, session)
    forget()
  }, [drafts, kind, id, session, forget])

  useEffect(() => {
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
    dirty,
    /** Текст на цю мить, а не на мить останнього показу. */
    now: () => live.current.value,
    base: () => live.current.base,
    isDirty: () => unsaved(live.current),
    /** Запис text почався; undefined — скінчився. */
    setWriting: (text?: T) => commit({ ...live.current, writing: text }),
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
    discard: () => {
      discarded.current = true
      clear()
    },
    /** Збережено саме submitted; дописане за цей час лишається зміною. */
    markSaved: (submitted: T, stored: T, rebase: (now: T, stored: T) => T) => {
      const { value } = live.current
      const more = !same(value, submitted)
      commit({ value: more ? rebase(value, stored) : stored, base: stored })
      // Чернетку дописаного замінюємо новою, а не стираємо.
      if (more) write()
      else clear()
    },
  }
}
