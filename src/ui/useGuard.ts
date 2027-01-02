import { useEffect, useState } from 'react'

/**
 * Нове завдання перші ms не приймає натискань: подвійний дотик не спрацює.
 * Це лише від поспіху. Чужу відповідь відкидає ядро за номером завдання.
 * Пауза, що застала відлік, починає його знову.
 */
export function useGuard(id: string, open: boolean, ms = 400): boolean {
  const [readyFor, setReadyFor] = useState<string>()
  const ready = readyFor === id
  useEffect(() => {
    if (!open || ready) return
    const timer = setTimeout(() => setReadyFor(id), ms)
    return () => clearTimeout(timer)
  }, [open, ready, id, ms])
  return open && ready
}
