import { useEffect, useRef, useState } from 'react'
import { HomeSections } from '../home/HomeSections'
import { contactList, type PartId, type SiteContent } from './site'

/** Ширина, на якій малюємо сторінку перед зменшенням. */
const pageWidth = 1280

/** Головна з незбереженими змінами. Натискати в ній нічого не можна. */
export function SitePreview({
  content,
  photoUrl,
  part,
}: {
  content: SiteContent
  photoUrl: (path: string) => string | undefined
  /** Яку частину зараз змінюють: прокручуємо до неї. */
  part?: PartId
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    )
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const target = box.current?.querySelector(`[data-part="${part}"]`)
    if (!box.current || !target) return
    // Не scrollIntoView: він рухав би й саму сторінку редактора.
    box.current.scrollTop +=
      target.getBoundingClientRect().top -
      box.current.getBoundingClientRect().top
    // Перший викладач додає на сторінку цілу секцію.
  }, [part, content.teachers.items.length])

  // Телефон показує сторінку як є, компʼютер — зменшену широку.
  const isPhone = !window.matchMedia('(min-width: 48rem)').matches

  return (
    <div
      ref={box}
      role="region"
      aria-label="Перегляд головної сторінки"
      tabIndex={0}
      className="h-[75dvh] overflow-x-hidden overflow-y-auto rounded-14 border-2 border-line bg-white"
    >
      {width > 0 && (
        <div
          inert
          style={
            isPhone ? undefined : { width: pageWidth, zoom: width / pageWidth }
          }
        >
          <HomeSections
            site={content}
            contacts={contactList(content.contacts)}
            photoUrl={photoUrl}
            form={<p className="rounded-14 bg-white p-7">Тут форма заявки.</p>}
          />
        </div>
      )}
    </div>
  )
}
