import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { DraftKind, DraftStore, Saved } from '../authoring/repository'
import {
  ConflictDialog,
  copyMessage,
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
  send: (value: T, base: T, replacing: boolean) => Promise<Saved<T>>
  /** Запис із версіями, які зараз у сховищі. */
  overLatest: (value: T) => Promise<T>
  /** Зміст now поверх версій stored. */
  rebase: (now: T, stored: T) => T
  /** Зберігає як новий запис і повертає його адресу. */
  sendCopy: (value: T) => Promise<Saved<string>>
  preview: boolean
  onClosePreview: () => void
}

/** Збереження, чернетка й захист від втрати — однакові для гри та набору. */
export function useEditing<T>(options: Options<T>) {
  const { what, send, overLatest, rebase, sendCopy } = options
  const { preview, onClosePreview } = options
  const draft = useDraft(options)
  const { dirty, markSaved } = draft
  const navigate = useNavigate()
  const [failure, setFailure] = useState('')
  /** over — запис у версії, про яку питаємо. Зміст беремо з екрана. */
  const [conflict, setConflict] = useState<{ over: T; again: boolean }>()
  const [leave, setLeave] = useState<string>()
  const running = useRef<Promise<boolean>>(undefined)

  useEffect(() => {
    if (leave && !dirty) void navigate(leave)
  }, [leave, dirty, navigate])

  /** Одна дія за раз: подвійне натискання не створює другої гри чи копії. */
  const run = (action: () => Promise<boolean>) =>
    (running.current ??= action()
      .catch(() => {
        setFailure(saveMessages.unavailable)
        return false
      })
      .finally(() => (running.current = undefined)))

  async function write(over?: T) {
    const again = over !== undefined
    // Надсилаємо й позначаємо збереженим той самий текст.
    const text = draft.now()
    draft.setWriting(text)
    const result = await send(
      again ? rebase(text, over) : text,
      draft.base(),
      again,
    ).finally(() => draft.setWriting())
    if (result.ok) {
      setFailure('')
      setConflict(undefined)
      markSaved(text, result.value, rebase)
      return true
    }
    if (result.problem === 'conflict')
      setConflict({ over: await overLatest(text), again })
    else {
      // Пояснення стоїть на сторінці: вікно його закривало б.
      setConflict(undefined)
      setFailure(saveMessages[result.problem])
    }
    return false
  }
  const save = (over?: T) => run(() => write(over))
  /** Перед виходом: разом із дописаним, поки йшло попереднє збереження. */
  async function saveAll() {
    do if (!(await save())) return false
    while (draft.isDirty())
    return true
  }

  const saveCopy = () =>
    void run(async () => {
      const text = draft.now()
      const result = await sendCopy(text)
      setConflict(undefined)
      if (!result.ok) setFailure(saveMessages[result.problem])
      // Дописаного в копії немає: лишаємо його тут незбереженим.
      else if (JSON.stringify(draft.now()) !== JSON.stringify(text))
        setFailure(copyMessage)
      else {
        // Зміни вже в копії, тож тут їх більше не бережемо.
        markSaved(text, text, (now) => now)
        setLeave(result.value)
      }
      return false
    })

  const closeConflict = useCallback(() => setConflict(undefined), [])

  return {
    ...draft,
    failure,
    save,
    /** Зберегти, якщо треба, і перейти. stored — запис уже є у сховищі. */
    saveAndGo: async (url: string, stored: boolean) => {
      if ((stored && !draft.isDirty()) || (await saveAll())) setLeave(url)
    },
    dialogs: (
      <>
        <UnsavedGuard
          dirty={dirty}
          preview={preview}
          onClosePreview={onClosePreview}
          onSave={saveAll}
          onDiscard={draft.discard}
        />
        <RecoverDialog
          at={draft.found?.at}
          more={draft.more}
          onRestore={draft.restore}
          onDiscard={draft.dropFound}
        />
        <ConflictDialog
          open={conflict !== undefined}
          again={conflict?.again === true}
          what={what}
          onCopy={saveCopy}
          onReplace={() => void save(conflict?.over)}
          onClose={closeConflict}
        />
      </>
    ),
  }
}
