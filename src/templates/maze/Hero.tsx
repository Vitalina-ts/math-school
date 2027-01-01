/** Герой із наплічником. x, y — середина. */
export const Hero = ({
  x,
  y,
  size,
  opacity = 1,
}: {
  x: number
  y: number
  size: number
  opacity?: number
}) => (
  <g
    data-hero=""
    transform={`translate(${x} ${y}) scale(${size / 20})`}
    opacity={opacity}
  >
    <rect
      x="-25"
      y="-8"
      width="12"
      height="21"
      rx="4"
      fill="#c9282c"
      stroke="#161a3a"
      strokeWidth="2"
    />
    <circle r="20" fill="#ffd23f" stroke="#161a3a" strokeWidth="2.500" />
    <circle cx="0" cy="-3" r="2.700" fill="#161a3a" />
    <circle cx="10" cy="-3" r="2.700" fill="#161a3a" />
    <path
      d="M-3 7q8 7 15-1"
      fill="none"
      stroke="#161a3a"
      strokeWidth="2.500"
      strokeLinecap="round"
    />
  </g>
)
