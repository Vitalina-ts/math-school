import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { CabinetLayout } from '../cabinet/CabinetLayout'
import type { Cabinet } from '../cabinet/cabinets'
import { toReview } from './reviewLists'
import {
  getTeacherHomework,
  ReviewsContext,
  type TeacherHomework,
} from './teacherReviews'

/** Кабінет викладача: у меню видно, скільки робіт чекає на перевірку. */
export function TeacherCabinet({ cabinet }: { cabinet: Cabinet }) {
  const { pathname } = useLocation()
  const [homework, setHomework] = useState<TeacherHomework | null>()
  // Відповідь на старіший запит не має замінити новішу.
  const version = useRef(0)

  const reload = useCallback(async () => {
    const current = ++version.current
    const found = await getTeacherHomework()
    if (version.current !== current) return
    // Без інтернету лишаємо відомий список.
    setHomework((before) => found ?? before ?? null)
  }, [])

  // Нові роботи зʼявляються після переходу між сторінками й повернення на вкладку.
  useEffect(() => {
    void reload()
  }, [reload, pathname])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [reload])

  const count = homework ? toReview(homework.works).length : 0
  return (
    <ReviewsContext value={{ homework, reload }}>
      <CabinetLayout cabinet={cabinet} news={{ homework: count }} />
    </ReviewsContext>
  )
}
