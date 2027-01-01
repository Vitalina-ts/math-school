import { useCallback, useEffect, useState } from 'react'
import type { Field } from '../authoring/problems'

type Target = Field | 'step' | 'preview'

/** Просить поставити курсор у позначене data-field місце після показу екрана. */
export function useFocus(first?: Target) {
  const [request, setRequest] = useState(first && { field: first })
  useEffect(() => {
    if (!request) return
    const target = document.querySelector<HTMLElement>(
      `[data-field="${request.field}"]`,
    )
    target?.closest('details')?.setAttribute('open', '')
    target?.focus()
  }, [request])
  return useCallback((field: Target) => setRequest({ field }), [])
}
