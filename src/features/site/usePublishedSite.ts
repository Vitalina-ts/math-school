import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { photoPaths, type SiteContent } from './site'
import { fetchPhotoUrls, fetchPublishedSite } from './siteApi'

/** Скільки чекаємо на базу, перш ніж показати тексти з коду. */
const patience = 3000

/**
 * undefined — ще чекаємо, null — тексти з home.ts. Запізнілу відповідь не
 * показуємо: сторінка не має змінюватися, коли її вже читають.
 */
export function usePublishedSite() {
  const [site, setSite] = useState<SiteContent | null | undefined>(
    supabase ? undefined : null,
  )
  useEffect(() => {
    if (!supabase) return
    let waiting = true
    const show = (found: SiteContent | null) => {
      if (waiting) setSite(found)
      waiting = false
    }
    const timer = setTimeout(() => show(null), patience)
    fetchPublishedSite().then(show, () => show(null))
    return () => {
      waiting = false
      clearTimeout(timer)
    }
  }, [])
  return site
}

/** Посилання на фото з цих текстів. */
export function useSitePhotos(site: SiteContent) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const paths = photoPaths(site).join(' ')
  useEffect(() => {
    if (!paths) return
    let current = true
    void fetchPhotoUrls(paths.split(' ')).then((found) => {
      if (current) setUrls((known) => ({ ...known, ...found }))
    })
    return () => {
      current = false
    }
  }, [paths])
  return (path: string): string | undefined => urls[path]
}
