import { useEffect, useRef, useState } from 'react'

/** Повідомлення про зроблене. Після видалення картки сюди ж іде фокус. */
export function useNews() {
  const [news, setNews] = useState({ text: '', focus: false })
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (news.focus) ref.current?.focus()
  }, [news])
  return {
    tell: (text: string, focus = false) => setNews({ text, focus }),
    element: (
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        className={
          news.text ? 'mb-5 rounded-[14px] bg-ok-soft p-4 text-ok' : ''
        }
      >
        {news.text}
      </p>
    ),
  }
}
