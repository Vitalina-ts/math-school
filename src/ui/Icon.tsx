const paths = {
  back: 'M12 4l-6 6 6 6',
  copy: 'M7 7h9v9H7zM4 13V4h9',
  dots: 'M4.500 10h.01M10 10h.01M15.500 10h.01',
  down: 'M10 4v12M5 11l5 5 5-5',
  download: 'M10 3v9M6 8.500l4 4 4-4M4 16.500h12',
  games: 'M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z',
  plus: 'M10 4v12M4 10h12',
  sets: 'M4 3h12v14H4zM7 7h6M7 10h6M7 13h4',
  trash: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11',
  up: 'M10 16V4M5 9l5-5 5 5',
  upload: 'M10 13V4M6 7.500l4-4 4 4M4 16.500h12',
  warn: 'M10 3l8 14H2zM10 8v4M10 14.500h.01',
  bulb: 'M7 13a5 5 0 1 1 6 0v2H7zM8 17.5h4',
  check: 'M4 10.5l4 4 8-9',
  heart: 'M10 17L3 10a4 4 0 0 1 7-5 4 4 0 0 1 7 5z',
  moon: 'M16 12A7 7 0 1 1 8 4a6 6 0 0 0 8 8z',
  pause: 'M7 4v12M13 4v12',
  play: 'M6 4l10 6-10 6z',
  redo: 'M15 5v4h-4M15 9a6 6 0 1 0 0 4',
  sun: 'M13.4 10a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1',
  x: 'M5 5l10 10M15 5L5 15',
}

/** Значок лише доповнює підпис, тож зчитувач його не читає. */
export function Icon({
  name,
  filled = false,
}: {
  name: keyof typeof paths
  filled?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="size-5 shrink-0"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
