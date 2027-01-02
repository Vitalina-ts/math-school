import { useCallback, useEffect, useState } from 'react'
import type { Library, Repository } from '../authoring/repository'

/** Усі ігри й набори. Оновлюється, коли їх змінили в іншій вкладці. */
export function useLibrary(repository: Repository) {
  const [library, setLibrary] = useState<Library | 'loading' | 'failed'>(
    'loading',
  )
  /** Повертає те, що щойно прочитано. */
  const reload = useCallback(
    () =>
      repository.load().then(
        (library) => {
          setLibrary(library)
          return library
        },
        () => void setLibrary('failed'),
      ),
    [repository],
  )
  useEffect(() => {
    void reload()
    return repository.subscribe(() => void reload())
  }, [repository, reload])
  return { library, reload }
}
