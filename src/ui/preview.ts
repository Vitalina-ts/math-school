import { createContext } from 'react'

/** Гра відкрита як перегляд: замість шапки сайту — «Закрити перегляд». */
export const PreviewContext = createContext<(() => void) | undefined>(undefined)
