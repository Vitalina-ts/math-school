import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { when } from './time'

/** Незбережене не зникає мовчки: ні під час переходу, ні разом із вкладкою. */
export function UnsavedGuard({
  dirty,
  preview,
  onClosePreview,
  onSave,
  onDiscard,
}: {
  dirty: boolean
  /** Під час перегляду «Назад» браузера повертає до редактора. */
  preview: boolean
  onClosePreview: () => void
  /** true — збережено, можна йти. */
  onSave: () => Promise<boolean>
  onDiscard: () => void
}) {
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (dirty || preview) && currentLocation.pathname !== nextLocation.pathname,
  )
  const stay = () => blocker.reset?.()
  useEffect(() => {
    if (blocker.state !== 'blocked' || !preview) return
    blocker.reset()
    onClosePreview()
  }, [blocker, preview, onClosePreview])
  return (
    <Modal
      open={blocker.state === 'blocked' && !preview}
      onClose={stay}
      title="Зміни не збережено"
      actions={
        <>
          <Button
            autoFocus
            onClick={() =>
              void onSave().then((saved) =>
                saved ? blocker.proceed?.() : stay(),
              )
            }
          >
            Зберегти й вийти
          </Button>
          <Button variant="outline" onClick={stay}>
            Залишитися
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onDiscard()
              blocker.proceed?.()
            }}
          >
            Не зберігати
          </Button>
        </>
      }
    >
      <p>Якщо вийти без збереження, останні зміни зникнуть.</p>
    </Modal>
  )
}

export function RecoverDialog({
  at,
  more,
  onRestore,
  onDiscard,
}: {
  at?: string
  /** Чернетки з інших вкладок, які ще чекають на рішення. */
  more: number
  onRestore: () => void
  onDiscard: () => void
}) {
  return (
    <Modal
      open={at !== undefined}
      // Випадкове натискання поза вікном не має нічого вирішувати.
      onClose={() => undefined}
      title="Є незбережені зміни"
      actions={
        <>
          <Button autoFocus onClick={onRestore}>
            Відновити
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            Відкинути
          </Button>
        </>
      }
    >
      <p>
        Ви не зберегли зміни
        {at && ` від ${when(at)}`}. Можливо, вони ще відкриті в іншій вкладці.
        Відновити їх тут? Якщо відкинути, повернути їх не вийде.
      </p>
      {more > 0 && (
        <p className="mt-2">
          Є ще чернетки з інших вкладок: {more}. Якщо відновити цю, решту
          запропонуємо наступного разу.
        </p>
      )}
    </Modal>
  )
}

export function ConflictDialog({
  open,
  again,
  what,
  onCopy,
  onReplace,
  onClose,
}: {
  open: boolean
  /** Поки людина вирішувала, запис змінили ще раз. */
  again: boolean
  what: string
  onCopy: () => void
  onReplace: () => void
  onClose: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Змінено в іншій вкладці"
      actions={
        <>
          <Button autoFocus onClick={onCopy}>
            Зберегти як копію
          </Button>
          <Button variant="danger" onClick={onReplace}>
            Замінити
          </Button>
          <Button variant="outline" onClick={onClose}>
            Скасувати
          </Button>
        </>
      }
    >
      {again && (
        <p role="alert" className="mb-2 font-semibold">
          Поки ви вирішували, {what.toLowerCase()} змінили ще раз. Нічого не
          замінено. Замінити й цю, новішу версію?
        </p>
      )}
      <p>
        {what} змінили або видалили в іншій вкладці, поки ви редагували. Копія
        збереже обидві версії. «Замінити» залишить лише вашу.
      </p>
    </Modal>
  )
}

export const copyMessage =
  'Копію збережено, але без тексту, який ви дописали потім. Він лишився тут і ще не збережений.'

export const saveMessages = {
  full: 'Не збережено: у браузері скінчилося місце. Ваш текст лишився на екрані. Завантажте копію, видаліть зайві ігри в іншій вкладці й повторіть.',
  unavailable:
    'Не збережено: браузер не дає зберігати дані. Ваш текст лишився на екрані. Використовуйте HTTPS або localhost і сучасний браузер із Web Locks. Перевірте налаштування приватності.',
  busy: 'Інша вкладка ще записує. Нічого не змінено. Закрийте інші вкладки Math Studio або оновіть їх і спробуйте ще раз.',
  conflict: 'Не збережено: дані змінили в іншій вкладці. Оновіть сторінку.',
  used: 'Ці завдання потрібні іншій грі, тож видалити їх не можна.',
}
