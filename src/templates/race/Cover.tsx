import { Car } from './parts'

/** Картинка гри для карток. */
export function Cover() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 104"
      className="block w-full rounded-[9px] bg-[#ffc9c9]"
    >
      <path
        d="M14 22h22v20H14zM48 10h24v32H48zM92 18h20v24H92zM136 8h24v34h-24zM182 20h26v22h-26z"
        fill="#f09a9a"
      />
      <path d="M0 38h240v66H0z" fill="#161a3a" />
      <path d="M0 38h240M0 102h240" stroke="#fff" strokeWidth="2" />
      <path
        d="M0 71h240"
        stroke="#fff"
        strokeWidth="2"
        strokeDasharray="16 12"
        opacity=".6"
      />
      <Car color="red" at="translate(132 33) scale(.52)" />
      <Car color="blue" at="translate(58 64) scale(.52)" />
    </svg>
  )
}
