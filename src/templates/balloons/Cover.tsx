const cloud =
  'M0 22a11 11 0 0110-13 16 16 0 0130-3 12 12 0 0118 8 8 8 0 01-2 8z'

/** Картинка гри для карток. */
export function Cover() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 104"
      className="block w-full rounded-[9px] bg-[#dfe4ff]"
    >
      <path transform="translate(18 18) scale(.7)" d={cloud} fill="#fff" />
      <path transform="translate(180 60) scale(.8)" d={cloud} fill="#fff" />
      {[
        { x: 78, y: 48, color: '#e5383b' },
        { x: 122, y: 40, color: '#2540cf' },
        { x: 166, y: 50, color: '#ffd23f' },
      ].map(({ x, y, color }) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path
            d="M0 25q5 14-1 34"
            fill="none"
            stroke="#161a3a"
            strokeWidth="2"
          />
          <path d="M-4 30h8l-4-7z" fill={color} />
          <ellipse rx="20" ry="25" fill={color} />
          <ellipse cx="-8" cy="-11" rx="4" ry="7" fill="#fff" opacity=".5" />
        </g>
      ))}
    </svg>
  )
}
