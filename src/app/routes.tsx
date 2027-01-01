import type { RouteObject } from 'react-router'
import {
  createLocalDrafts,
  createLocalRepository,
} from '../data/localRepository'
import { ErrorPage } from '../pages/ErrorPage'
import { HomePage } from '../pages/HomePage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { loadOwn, orExample } from './loadGame'

/**
 * Лише тут сторінки зʼєднуються з джерелом даних. База замінить ці два рядки,
 * а сторінки лишаться такими самими.
 */
const repository = createLocalRepository()
const drafts = createLocalDrafts()
const own = loadOwn(repository)
const any = orExample(own)

export const routes: RouteObject[] = [
  {
    errorElement: <ErrorPage />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/play/:code',
        // Плеєр завантажується лише на сторінці гри.
        lazy: async () => {
          const { PlayPage } = await import('../pages/PlayPage')
          return { element: <PlayPage key="any" load={any} /> }
        },
      },
      {
        path: '/play/my/:code',
        lazy: async () => {
          const { PlayPage } = await import('../pages/PlayPage')
          return { element: <PlayPage key="own" load={own} /> }
        },
      },
      // Конструктор учень не завантажує.
      {
        path: '/teach/games',
        lazy: async () => {
          const { MyGamesPage } = await import('../pages/MyGamesPage')
          return {
            element: <MyGamesPage repository={repository} drafts={drafts} />,
          }
        },
      },
      {
        path: '/teach/games/new',
        lazy: async () => {
          const { NewGamePage } = await import('../pages/NewGamePage')
          return { element: <NewGamePage repository={repository} /> }
        },
      },
      {
        path: '/teach/games/:id',
        lazy: async () => {
          const { GameEditorPage } = await import('../pages/GameEditorPage')
          return {
            element: <GameEditorPage repository={repository} drafts={drafts} />,
          }
        },
      },
      {
        path: '/teach/sets',
        lazy: async () => {
          const { MySetsPage } = await import('../pages/MySetsPage')
          return {
            element: <MySetsPage repository={repository} drafts={drafts} />,
          }
        },
      },
      {
        path: '/teach/sets/:id',
        lazy: async () => {
          const { SetEditorPage } = await import('../pages/SetEditorPage')
          return {
            element: <SetEditorPage repository={repository} drafts={drafts} />,
          }
        },
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
