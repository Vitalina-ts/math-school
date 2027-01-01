/** Картинка гри для карток. */
export function Cover() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 104"
      className="block w-full rounded-[9px] bg-[#ffd23f]"
    >
      <path d="M0 96h240v8H0z" fill="#e0ab14" />
      <path d="M28 54h44v32H28zM80 54h44v32H80z" fill="#2540cf" />
      <path d="M28 54h44v7H28zM80 54h44v7H80z" fill="#4a63e8" />
      <path d="M72 78h8v4h-8zM124 78h10v4h-10z" fill="#161a3a" />
      <path d="M134 32h32v54h-32zM166 54h40v32h-40z" fill="#c9282c" />
      <path
        d="M130 26h40v8h-40zM186 34h12v20h-12zM182 30h20v6h-20zM206 86h14l-14-16z"
        fill="#161a3a"
      />
      <path d="M142 42h16v14h-16z" fill="#dfe4ff" />
      {[40, 60, 92, 112, 146, 172, 196].map((x) => (
        <g key={x}>
          <circle cx={x} cy="88" r="8" fill="#161a3a" />
          <circle cx={x} cy="88" r="3" fill="#fff" />
        </g>
      ))}
    </svg>
  )
}
