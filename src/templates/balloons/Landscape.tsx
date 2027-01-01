/** Небо, хмари й пагорби. У темній темі — ніч із місяцем. */
export function Landscape() {
  return (
    <div aria-hidden="true" className="absolute inset-0 bg-sky">
      {['top-[14%] left-[4%]', 'top-[6%] right-[6%]'].map((place) => (
        <svg
          key={place}
          viewBox="0 -8 60 32"
          className={`absolute w-17 row:w-27 dark:opacity-15 ${place}`}
        >
          <path
            d="M0 22a11 11 0 0110-13 16 16 0 0130-3 12 12 0 0118 8 8 8 0 01-2 8z"
            fill="#fff"
          />
        </svg>
      ))}
      <svg
        viewBox="0 0 20 20"
        className="absolute top-2 left-3 hidden w-9 row:left-[8%] row:w-14 dark:block"
      >
        <path d="M16 12A7 7 0 118 4a6 6 0 008 8z" fill="#ffd23f" />
      </svg>
      <svg
        viewBox="0 0 1200 170"
        preserveAspectRatio="none"
        className="absolute bottom-0 h-[22%] max-h-42 w-full"
      >
        <path d="M0 80Q300-10 620 60T1200 30V170H0z" fill="var(--color-hill)" />
        <path
          d="M0 120Q340 60 700 120T1200 90V170H0z"
          fill="var(--color-hill-near)"
        />
      </svg>
    </div>
  )
}
