import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'

/** Викладач має знати це до того, як пообіцяє гру учням. */
export function LocalNotice({ children }: { children?: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-[14px] bg-soft p-4 text-[0.9375rem]">
      <span className="mt-0.5 text-link">
        <Icon name="warn" />
      </span>
      <div>
        <p>
          <b>Ігри доступні лише в цьому браузері.</b> На іншому пристрої чи в
          учня вдома вони не відкриються, а очищення даних браузера їх зітре.
        </p>
        {children}
      </div>
    </div>
  )
}
