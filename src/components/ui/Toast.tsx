import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { CloseButton } from './CloseButton'

const HIDE_AFTER_MS = 6000

const ToastContext = createContext<((message: string) => void) | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  // Новий обʼєкт на кожен виклик перезапускає таймер навіть для того самого тексту.
  const [toast, setToast] = useState<{ message: string } | null>(null)
  const [paused, setPaused] = useState(false)

  const showToast = useCallback((message: string) => setToast({ message }), [])

  function hide() {
    setToast(null)
    setPaused(false)
  }

  useEffect(() => {
    if (!toast || paused) return
    const timer = setTimeout(() => setToast(null), HIDE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [toast, paused])

  return (
    <ToastContext value={showToast}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center"
      >
        {toast && (
          <div
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className="pointer-events-auto flex max-w-lg items-center gap-3 rounded-14 bg-ink py-2 pr-2 pl-5 text-label text-white"
          >
            <p>{toast.message}</p>
            <CloseButton label="Закрити повідомлення" onClick={hide} />
          </div>
        )}
      </div>
    </ToastContext>
  )
}

export function useToast() {
  const showToast = useContext(ToastContext)
  if (!showToast) throw new Error('useToast must be used inside ToastProvider')
  return showToast
}
