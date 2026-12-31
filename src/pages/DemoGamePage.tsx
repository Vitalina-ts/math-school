import { useState } from 'react'
import { Select } from '../components/ui/Field'
import type { Speed } from '../features/studio/core/game'
import { demoGame } from '../features/studio/demoGame'
import { GamePlayer } from '../features/studio/GamePlayer'

/** Службова сторінка: спробувати гру, доки викладач ще не може створити свою. */
export function DemoGamePage() {
  const [speed, setSpeed] = useState<Speed>('calm')
  return (
    <GamePlayer
      game={{ ...demoGame, settings: { ...demoGame.settings, speed } }}
      intro={
        <div className="mt-5">
          <Select
            label="Швидкість (для проби)"
            value={speed}
            onChange={(event) => setSpeed(event.target.value as Speed)}
          >
            <option value="calm">Спокійна</option>
            <option value="normal">Звичайна</option>
            <option value="fast">Швидка</option>
          </Select>
        </div>
      }
    />
  )
}
