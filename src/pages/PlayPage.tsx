import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { LoadGame, Unplayable } from '../data/games'
import { gameDefects } from '../engine/defects'
import type { Game } from '../engine/game'
import { GamePlayer } from '../play/GamePlayer'
import { findTemplate } from '../templates/registry'
import { Button } from '../ui/Button'
import { buttonClass } from '../ui/buttonStyles'
import { Message } from './Message'

type State = 'loading' | 'missing' | 'failed' | Game | Unplayable

function SharedGame({ code, load }: { code: string; load: LoadGame }) {
  const [state, setState] = useState<State>('loading')

  const request = useCallback(
    () =>
      load(code).then(
        (game) => setState(game ?? 'missing'),
        () => setState('failed'),
      ),
    [code, load],
  )
  useEffect(() => {
    void request()
  }, [request])

  if (state === 'loading') {
    return (
      <Message title="Гра завантажується">
        <p role="status">Завантаження…</p>
      </Message>
    )
  }
  if (state === 'failed') {
    return (
      <Message title="Гра не завантажилася">
        <p role="alert">Перевірте інтернет і спробуйте ще раз.</p>
        <Button
          onClick={() => {
            setState('loading')
            void request()
          }}
        >
          Спробувати ще раз
        </Button>
      </Message>
    )
  }
  if (state !== 'missing' && 'reasons' in state) return <NotReady {...state} />
  const template = state !== 'missing' && findTemplate(state.template)
  if (!template) {
    return (
      <Message title="Гру не знайдено">
        <p>
          Перевірте посилання: у ньому може бути помилка. Якщо гру створив
          викладач, відкрийте її в тому браузері, де її зробили: на інших
          пристроях вона поки не працює.
        </p>
        <Link to="/" className={buttonClass()}>
          На головну
        </Link>
      </Message>
    )
  }
  // Остання межа: хоч би звідки прийшли дані, зламана гра не почнеться.
  const reasons = gameDefects(state)
  if (reasons.length) return <NotReady reasons={reasons} />
  return <GamePlayer game={state} template={template} />
}

function NotReady({ reasons, edit }: { reasons: string[]; edit?: string }) {
  return (
    <Message title="Гру ще не завершено">
      <div>
        <p>Щоб її почати, треба виправити:</p>
        <ul className="mt-2 list-disc pl-5">
          {reasons.slice(0, 5).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
          {reasons.length > 5 && <li>і ще {reasons.length - 5}</li>}
        </ul>
      </div>
      {edit ? (
        <Link to={edit} className={buttonClass()}>
          Виправити
        </Link>
      ) : (
        <Link to="/" className={buttonClass()}>
          На головну
        </Link>
      )}
    </Message>
  )
}

/** Гра за посиланням. Входу не потребує. Звідки беруться ігри, вирішує app. */
export function PlayPage({ load }: { load: LoadGame }) {
  const { code = '' } = useParams()
  return <SharedGame key={code} code={code} load={load} />
}
