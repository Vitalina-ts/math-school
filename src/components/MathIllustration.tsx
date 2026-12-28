/** Малюнок із Figma. Вбудований у сторінку, щоб формула мала шрифт сайту. */
export function MathIllustration() {
  return (
    <svg aria-hidden="true" viewBox="0 0 600 430" className="w-full">
      <circle cx="330" cy="230" r="205" fill="#3854e6" />
      <path d="M0 372H600V430H0z" fill="#ffd23f" />
      <path d="M0 372H600v12H0z" fill="#e8a90c" />
      <g transform="rotate(-5 300 210)">
        <path d="M142 62h330v300H142z" fill="#162a9c" />
        <path d="M130 48h330v300H130z" fill="#fff" />
        <path
          d="M151.5 48v300M173.5 48v300M195.5 48v300M217.5 48v300M239.5 48v300M261.5 48v300M283.5 48v300M305.5 48v300M327.5 48v300M349.5 48v300M371.5 48v300M393.5 48v300M415.5 48v300M437.5 48v300M459.5 48v300M130 69.5h330M130 91.5h330M130 113.5h330M130 135.5h330M130 157.5h330M130 179.5h330M130 201.5h330M130 223.5h330M130 245.5h330M130 267.5h330M130 289.5h330M130 311.5h330M130 333.5h330"
          fill="none"
          stroke="#c9d2ff"
          strokeWidth="1"
        />
        <path d="M414 48v300" stroke="#e5383b" strokeWidth="2" />
        <path d="M160 290H400M240 325V75" stroke="#161a3a" strokeWidth="3" />
        <path
          d="M166 92C200 360 280 360 314 92"
          fill="none"
          stroke="#2540cf"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <text
          x="306"
          y="250"
          fontSize="27"
          className="font-heading"
          fill="#e5383b"
        >
          y = x²
        </text>
      </g>
      <path d="M455 384l55-150 72 150z" fill="#e5383b" />
      <path d="M510 234l72 150h-38z" fill="#b3202a" />
      <path d="M26 290l62-24 62 24v80l-62 24-62-24z" fill="#ffd23f" />
      <path d="M26 290l62 24v80l-62-24z" fill="#ffe48a" />
      <path d="M88 314l62-24v80l-62 24z" fill="#e8a90c" />
      <g transform="rotate(38 480 120)">
        <path d="M466 40h28v130h-28z" fill="#ffd23f" />
        <path d="M480 40h14v130h-14z" fill="#e8a90c" />
        <path d="M466 170h28l-14 34z" fill="#ffe3c2" />
        <path d="M475 192h10l-5 12z" fill="#161a3a" />
        <path d="M466 22h28v18h-28z" fill="#ffb3b3" />
      </g>
    </svg>
  )
}
