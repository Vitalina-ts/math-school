import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

type HudProps = {
  title: string
  /** Номер завдання від 1. */
  current: number
  total: number
  lives: number
  maxLives: number
  /** Помилки життів не забирають: рахувати нічого. */
  endless?: boolean
  /** undefined — підказки немає. */
  hintOpen?: boolean
  onHint: () => void
  onPause: () => void
  onExit: () => void
}

/** Більше сердечок на телефоні не вміститься: далі показуємо числом. */
const heartsLimit = 5

export function Hud({
  title,
  current,
  total,
  lives,
  maxLives,
  endless,
  hintOpen,
  onHint,
  onPause,
  onExit,
}: HudProps) {
  return (
    <header className="z-1 flex short:col-span-2 flex-wrap items-center gap-x-1.5 gap-y-2 bg-navy px-2 py-2 text-white min-[380px]:gap-x-2 min-[380px]:px-3 sm:gap-x-3 sm:px-6 [&_:focus-visible]:outline-white">
      <p className="hidden min-w-0 flex-1 truncate font-semibold lg:block">
        {title}
      </p>
      <div className="order-last flex w-full items-center gap-3 font-semibold sm:order-none sm:w-auto sm:flex-1 short:order-none short:w-auto short:flex-1">
        <p>
          <span className="sr-only">Завдання </span>
          {current} з {total}
        </p>
        <span
          aria-hidden="true"
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#3b4170] sm:max-w-65"
        >
          <span
            style={{ width: `${(current / total) * 100}%` }}
            className="block h-full bg-[#ffd23f]"
          />
        </span>
      </div>
      <div
        role="img"
        aria-label={
          endless ? 'Без обмеження життів' : `Життя: ${lives} з ${maxLives}`
        }
        className="mr-auto flex items-center gap-0.5 text-[#ff9a9a] min-[380px]:gap-1 sm:mr-0"
      >
        {endless ? (
          <span className="text-white">
            <span className="sm:hidden short:hidden">∞</span>
            <span className="hidden sm:inline short:inline">Без обмеження</span>
          </span>
        ) : maxLives > heartsLimit ? (
          <>
            <Icon name="heart" filled />
            <span className="text-white">
              {lives} з {maxLives}
            </span>
          </>
        ) : (
          Array.from({ length: maxLives }, (_, i) => (
            <span key={i} className={i < lives ? '' : 'text-[#8b93bd]'}>
              <Icon name="heart" filled={i < lives} />
            </span>
          ))
        )}
      </div>
      {hintOpen !== undefined && (
        <Button variant="dark" aria-expanded={hintOpen} onClick={onHint}>
          <Icon name="bulb" />
          <span className="max-[339px]:sr-only">Підказка</span>
        </Button>
      )}
      <Button variant="dark" aria-label="Пауза" onClick={onPause}>
        <Icon name="pause" />
      </Button>
      <Button variant="accent" onClick={onExit}>
        Вийти
      </Button>
    </header>
  )
}
