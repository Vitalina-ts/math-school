type CloseButtonProps = {
  label: string
  onClick: () => void
}

export function CloseButton({ label, onClick }: CloseButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-10 outline-current"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-6 fill-none stroke-current stroke-2"
      >
        <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
      </svg>
    </button>
  )
}
