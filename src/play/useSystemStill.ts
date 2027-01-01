import { useSyncExternalStore } from 'react'

const query = '(prefers-reduced-motion: reduce)'

/** У налаштуваннях телефона чи компʼютера вимкнено анімацію. */
export const useSystemStill = () =>
  useSyncExternalStore(
    (onChange) => {
      const media = matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => matchMedia(query).matches,
  )
