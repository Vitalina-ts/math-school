import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { DraftKind, DraftStore, Saved } from '../authoring/repository'
import {
  ConflictDialog,
  RecoverDialog,
  saveMessages,
  UnsavedGuard,
} from './Guards'
import { useDraft } from './useDraft'

type Options<T> = {
  drafts: DraftStore
  kind: DraftKind
  id: string
  saved: T
  parse: (value: unknown) => T | undefined
  /** «Гру» чи «Набір» — для вікна про іншу вкладку. */
  what: string
  send: (value: T, base: T, overwrite: boolean) => Promise<Saved<T>>
  /** Нові версії записів для того, що дописали під час збереження. */
  rebase: (now: T, stored: T) => T
  /** Зберігає як новий запис і повертає його адресу. */
  sendCopy: (value: T) => Promise<Saved<string>>
  preview: boolean
  onClosePreview: () => void
}

/** Збереження, чернетка й захист від втрати — однакові для гри та набору. */
export function useEditing<T>(options: Options<T>) {
  const { what, send, rebase, sendCopy, preview, onClosePreview } = options
  const draft = useDraft(options)
  const { value, base, dirty, markSaved } = draft
  const navigate = useNavigate()
  const [failure, setFailure] = useState('')
  const [conflict, setConflict] = useState(false)
  const [leave, setLeave] = useState<string>()
  const [count, setCount] = useState(0)
  const running = useRef<Promise<boolean>>(undefined)

  // Наступне збереження — лише коли на екрані вже нова версія запису:
  // подвійне натискання не створює другої гри й не дає хибного конфлікту.
  useEffect(() => {
    running.current = undefined
  }, [count])
  useEffect(() => {
    if (leave && !dirty) void navigate(leave)
  }, [leave, dirty, navigate])

  const save = (overwrite = false) =>
    (running.current ??= send(value, base, overwrite).then((result) => {
      setCount((now) => now + 1)
      if (result.ok) {
        setFailure('')
        setConflict(false)
        markSaved(value, result.value, rebase)
        return true
      }
      if (result.problem === 'conflict') setConflict(true)
      else setFailure(saveMessages[result.problem])
      return false
    }))

  const saveCopy = () =>
    void sendCopy(value).then((result) => {
      setConflict(false)
      if (!result.ok) return setFailure(saveMessages[result.problem])
      // Зміни вже в копії, тож тут їх більше не бережемо.
      markSaved(value, value, (now) => now)
      setLeave(result.value)
    })

  const closeConflict = useCallback(() => setConflict(false), [])

  return {
    ...draft,
    failure,
    save,
    /** Зберегти, якщо треба, і перейти. stored — запис уже є у сховищі. */
    saveAndGo: async (url: string, stored: boolean) => {
      if ((stored && !dirty) || (await save())) setLeave(url)
    },
    dialogs: (
      <>
        <UnsavedGuard
          dirty={dirty}
          preview={preview}
          onClosePreview={onClosePreview}
          onSave={() => save()}
          onDiscard={draft.discard}
        />
        <RecoverDialog
          at={draft.found?.at}
          more={draft.more}
          onRestore={draft.restore}
          onDiscard={draft.dropFound}
        />
        <ConflictDialog
          open={conflict}
          what={what}
          onCopy={saveCopy}
          onReplace={() => void save(true)}
          onClose={closeConflict}
        />
      </>
    ),
  }
}
