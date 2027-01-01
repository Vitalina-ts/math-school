import { useCallback, useEffect, useState } from 'react'

/** Запис для редактора: завантаження, відмова, немає або готово. */
export function useRecord<T>(load: () => Promise<T | undefined>) {
  const [state, setState] = useState<
    'loading' | 'failed' | 'missing' | { value: T }
  >('loading')
  const request = useCallback(
    () =>
      load().then(
        (value) => setState(value === undefined ? 'missing' : { value }),
        () => setState('failed'),
      ),
    [load],
  )
  useEffect(() => {
    void request()
  }, [request])
  return { state, retry: () => void request() }
}
