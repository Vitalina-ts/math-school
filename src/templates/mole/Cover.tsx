import { Carrot, Mole } from './parts'

/** Картинка гри для карток. */
export function Cover() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 104"
      className="block w-full rounded-[9px] bg-[#a9b8ff]"
    >
      <path d="M0 40Q66 22 132 36T240 30V104H0z" fill="#4ba57c" />
      <ellipse cx="66" cy="72" rx="44" ry="7" fill="#3b2418" />
      <ellipse cx="176" cy="72" rx="44" ry="7" fill="#3b2418" />
      <g transform="translate(66 72) scale(.72)">
        <Mole outline={false} />
      </g>
      <g transform="translate(206 46) rotate(24) scale(.9)">
        <Carrot />
      </g>
      <g fill="#fff" stroke="#161a3a" strokeWidth="2">
        <rect x="24" y="70" width="84" height="27" rx="5" />
        <rect x="134" y="70" width="84" height="27" rx="5" />
      </g>
      <g
        fontSize="17"
        fontWeight="700"
        textAnchor="middle"
        fill="#161a3a"
        className="font-heading"
      >
        <text x="66" y="90">
          28
        </text>
        <text x="176" y="90">
          24
        </text>
      </g>
      <g fill="#e8b796" stroke="#161a3a" strokeWidth="1.2">
        <ellipse cx="45" cy="70" rx="6.500" ry="5" />
        <ellipse cx="87" cy="70" rx="6.500" ry="5" />
      </g>
    </svg>
  )
}
