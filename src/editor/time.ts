const format = new Intl.DateTimeFormat('uk', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const hours = new Intl.DateTimeFormat('uk', {
  hour: '2-digit',
  minute: '2-digit',
})

/** 14:32 сьогодні, інакше 30 груд., 14:32. */
export function when(at: string, now = new Date()) {
  const date = new Date(at)
  return (date.toDateString() === now.toDateString() ? hours : format).format(
    date,
  )
}
