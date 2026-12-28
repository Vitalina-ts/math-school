/** Колір учня або групи в календарі. У базі лежить код, на екрані — колір теми. */
export const studentColors = [
  { value: '#a9b8ff', label: 'Бузковий', className: 'bg-lav' },
  { value: '#9fe0c0', label: 'Мʼятний', className: 'bg-mint' },
  { value: '#ffb3b3', label: 'Рожевий', className: 'bg-pink' },
  { value: '#ffc48a', label: 'Персиковий', className: 'bg-peach' },
  { value: '#ffd23f', label: 'Жовтий', className: 'bg-yel' },
]

export const colorClass = (value: string | null) =>
  studentColors.find((color) => color.value === value)?.className ?? 'bg-line'
