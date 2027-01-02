import { useRef, useState } from 'react'

/** Одна дія за раз: доки вона триває, повторне натискання нічого не робить. */
export function useOnce() {
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  async function once(action: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await action()
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, once }
}
