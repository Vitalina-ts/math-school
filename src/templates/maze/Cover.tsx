import { Hero } from './Hero'

/** Картинка гри для карток. */
export function Cover() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 104"
      className="block w-full rounded-[9px] bg-[#2540cf]"
    >
      <path d="M48 8h144v88H48z" fill="#1b2ea0" />
      <path
        d="M48 8h144v88H48zM77 8v29M77 67v29M106 37H77M106 37v30M135 8v29h28M163 67v29M135 67h28M106 67h29"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M120 52h29v0h29v-29"
        fill="none"
        stroke="#ffd23f"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="0 7"
      />
      {[
        [8, 14],
        [198, 14],
        [8, 66],
        [198, 66],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="34" height="24" rx="4" fill="#fff" />
          <rect
            x={x + 9}
            y={y + 10}
            width="16"
            height="4"
            rx="2"
            fill="#161a3a"
          />
        </g>
      ))}
      <path
        d="M48 15v22M192 15v22M48 67v22M192 67v22"
        stroke="#ffd23f"
        strokeWidth="6"
      />
      <Hero x={120} y={52} size={11} />
    </svg>
  )
}
