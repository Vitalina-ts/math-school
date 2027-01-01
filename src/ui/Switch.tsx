type SwitchProps = {
  label: string
  note: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

export function Switch({
  label,
  note,
  checked,
  disabled,
  onChange,
}: SwitchProps) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 border-t border-line py-3">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-dim">{note}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full bg-border transition-colors before:absolute before:top-1 before:left-1 before:size-6 before:rounded-full before:bg-white before:transition-transform checked:bg-blue checked:before:translate-x-5 disabled:cursor-default"
      />
    </label>
  )
}
