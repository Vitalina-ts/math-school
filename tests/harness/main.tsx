import { Profiler, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { newGame, newSet } from '../../src/authoring/model'
import { demoGame, fractionsGame } from '../../src/data/demoGame'
import type { LoadGame } from '../../src/data/games'
import {
  createLocalDrafts,
  createLocalRepository,
} from '../../src/data/localRepository'
import { GameEditor } from '../../src/editor/GameEditor'
import type { Game, Speed } from '../../src/engine/game'
import { ErrorPage } from '../../src/pages/ErrorPage'
import { PlayPage } from '../../src/pages/PlayPage'
import { loadTools } from '../../src/math/tools'
import { GamePlayer } from '../../src/play/GamePlayer'
import '../../src/styles.css'
import { balloons } from '../../src/templates/balloons'
import { maze } from '../../src/templates/maze'
import { mole } from '../../src/templates/mole'
import { race } from '../../src/templates/race'
import { templates } from '../../src/templates/registry'
import { train } from '../../src/templates/train'
import type { Template } from '../../src/templates/template'
import { late, lateGame } from './late'
import { longQuestions, mixedQuestions } from './long'
import { probe } from './probe'

/** Сторінка лише для тестів: стани, яких немає у вбудованих прикладах. */
const query = new URLSearchParams(location.search)
const count = Number(query.get('count') ?? 3)

const texts: Game = {
  ...fractionsGame,
  title: 'Довга назва гри, яка не вміщається в один рядок на телефоні',
  questions: [
    {
      id: 'long',
      text: 'Чому дорівнює сума кутів будь-якого опуклого чотирикутника?',
      options: [
        { id: 'a', text: '360 градусів', correct: true },
        { id: 'b', text: '180 градусів', correct: false },
        { id: 'c', text: 'залежить від сторін', correct: false },
      ],
    },
    {
      id: 'formula',
      text: '√(x+1) = 3, x = ?',
      options: [
        { id: 'a', text: '8', correct: true },
        { id: 'b', text: 'x^2', correct: false },
      ],
    },
  ],
}
const many: Game = {
  ...demoGame,
  questions: Array.from({ length: Number(query.get('many')) }, (_, i) => ({
    id: `q${i}`,
    text: `${i + 1} × 1 = ?`,
    options: [1, 101, 201].map((add, k) => ({
      id: String(k),
      text: String(i + add),
      correct: k === 0,
    })),
  })),
}
const game: Game = {
  ...(query.has('texts') ? texts : demoGame),
  ...(query.has('texts')
    ? {}
    : { questions: demoGame.questions.slice(0, count) }),
  ...(query.has('many') ? { questions: many.questions } : {}),
  ...(query.get('template') === 'late' ? { questions: lateGame } : {}),
  ...(query.has('mixed') ? { questions: mixedQuestions } : {}),
  ...(query.has('long') ? { questions: longQuestions } : {}),
  settings: {
    ...demoGame.settings,
    lives: Number(query.get('lives') ?? 3),
    ...(query.has('endless') && { endless: true }),
    still: query.has('still'),
    speed: (query.get('speed') as Speed | null) ?? 'calm',
  },
  templateSettings: {
    track: 'колія',
    schedule: query.has('schedule'),
    size: query.get('size') ?? 'medium',
    auto: query.has('auto'),
    fog: query.has('fog'),
    rivals: query.get('rivals') ?? 'even',
    nitro: query.get('nitro') ?? 'student',
    place: query.has('place'),
    signs: query.get('signs') ?? 'all',
  },
}

let attempts = 0
const load: LoadGame = async () => {
  if (query.get('page') === 'missing') return undefined
  if (query.get('page') === 'waiting') return new Promise(() => {})
  // StrictMode завантажує двічі. Обидва рази не вдається, повтор — так.
  if (attempts++ < 2) throw new Error('немає звʼязку')
  return game
}
const broken: Template = {
  ...balloons,
  Stage: () => {
    throw new Error('шаблон зламався')
  },
}
const template =
  { probe, broken, train, late, maze, race, mole }[
    query.get('template') ?? ''
  ] ?? balloons

// Скільки разів перемальовано гру.
const renders = { count: 0 }

// Тести міряють відповіді тим самим інструментом, що й конструктор.
Object.assign(window, { loadTools, templates, renders })

/** Редактор із шаблоном, якого немає в registry. */
const set = newSet()
set.questions[0] = {
  ...set.questions[0],
  text: '6 × 9 = ?',
  correct: '54',
  wrong: ['63', '45', ''],
}
const editor = (
  <GameEditor
    saved={{ game: newGame('balloons', set.id, undefined, 'Проба'), set }}
    games={[]}
    templates={[...templates, probe]}
    repository={createLocalRepository()}
    drafts={createLocalDrafts()}
  />
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            errorElement: <ErrorPage />,
            children: [
              {
                path: '/play/:code',
                element:
                  query.get('page') === 'editor' ? (
                    editor
                  ) : query.has('page') ? (
                    <PlayPage load={load} />
                  ) : (
                    <Profiler id="game" onRender={() => renders.count++}>
                      <GamePlayer game={game} template={template} />
                    </Profiler>
                  ),
              },
            ],
          },
        ],
        { initialEntries: ['/play/test'] },
      )}
    />
  </StrictMode>,
)
