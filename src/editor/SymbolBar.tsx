/** Знак і частина, яку одразу виділяємо, щоб людина ввела своє. */
const symbols: {
  label: string
  name: string
  insert: string
  select?: [number, number]
}[] = [
  { label: '½', name: 'Дріб', insert: '{1/2}', select: [1, 2] },
  { label: 'xⁿ', name: 'Степінь', insert: '^2', select: [1, 2] },
  { label: '√', name: 'Корінь', insert: '√(x)', select: [2, 3] },
  { label: 'xₙ', name: 'Індекс', insert: '_1', select: [1, 2] },
  { label: '×', name: 'Помножити', insert: '×' },
  { label: ':', name: 'Поділити', insert: ':' },
  { label: '−', name: 'Мінус', insert: '−' },
  { label: '±', name: 'Плюс-мінус', insert: '±' },
  { label: '≤', name: 'Менше або дорівнює', insert: '≤' },
  { label: '≥', name: 'Більше або дорівнює', insert: '≥' },
  { label: '≠', name: 'Не дорівнює', insert: '≠' },
  { label: 'π', name: 'Пі', insert: 'π' },
  { label: '°', name: 'Градус', insert: '°' },
  { label: '∞', name: 'Нескінченність', insert: '∞' },
]

export type MathInput = HTMLInputElement | HTMLTextAreaElement

/** Вставляє знак у поле, де востаннє був курсор. */
export function SymbolBar({ getField }: { getField: () => MathInput | null }) {
  function insert({ insert, select }: (typeof symbols)[number]) {
    const field = getField()
    if (!field?.isConnected) return
    const start = field.selectionStart ?? field.value.length
    const end = field.selectionEnd ?? start
    const free = field.maxLength - field.value.length + (end - start)
    if (field.maxLength >= 0 && insert.length > free) return
    field.focus({ preventScroll: true })
    field.setRangeText(insert, start, end, 'end')
    // React дізнається про зміну лише з події.
    field.dispatchEvent(new Event('input', { bubbles: true }))
    if (select) field.setSelectionRange(start + select[0], start + select[1])
  }
  return (
    <div
      role="group"
      aria-label="Математичні знаки"
      // Угорі екрана, доки видно завдання: клавіатура телефона її не закриє.
      className="sticky top-0 z-5 -mx-4 flex gap-1.5 overflow-x-auto border-y border-line bg-card px-4 py-2 sm:-mx-5 sm:px-5 lg:flex-wrap"
    >
      {symbols.map((symbol) => (
        <button
          key={symbol.name}
          type="button"
          title={symbol.name}
          // Курсор лишається в полі, і клавіатура на телефоні не ховається.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => insert(symbol)}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-border bg-card font-semibold hover:bg-soft"
        >
          <span aria-hidden="true">{symbol.label}</span>
          <span className="sr-only">{symbol.name}</span>
        </button>
      ))}
    </div>
  )
}
