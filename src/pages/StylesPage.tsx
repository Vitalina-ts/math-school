// Тимчасова сторінка для перевірки теми. Видалити разом із маршрутом /styles.

const colors = [
  { name: 'ink', className: 'bg-ink' },
  { name: 'blue', className: 'bg-blue' },
  { name: 'yel', className: 'bg-yel' },
  { name: 'red', className: 'bg-red' },
  { name: 'redt', className: 'bg-redt' },
  { name: 'lav', className: 'bg-lav' },
  { name: 'mint', className: 'bg-mint' },
  { name: 'pink', className: 'bg-pink' },
  { name: 'peach', className: 'bg-peach' },
  { name: 'paper', className: 'bg-paper' },
  { name: 'line', className: 'bg-line' },
  { name: 'dim', className: 'bg-dim' },
  { name: 'bline', className: 'bg-bline' },
  { name: 'tab', className: 'bg-tab' },
]

const headings = [
  { name: 'text-h1 · 46', className: 'text-h1' },
  { name: 'text-h2 · 30', className: 'text-h2' },
  { name: 'text-h3 · 20', className: 'text-h3' },
]

const texts = [
  { name: 'text-lead · 19', className: 'text-lead' },
  { name: 'text-body · 17', className: 'text-body' },
  { name: 'text-small · 16', className: 'text-small' },
]

const weights = [
  { name: 'Regular', className: 'font-normal' },
  { name: 'Medium', className: 'font-medium' },
  { name: 'Bold', className: 'font-bold' },
]

const alphabet =
  'Аа Бб Вв Гг Ґґ Дд Ее Єє Жж Зз Ии Іі Її Йй Кк Лл Мм Нн Оо Пп Рр Сс Тт Уу Фф Хх Цц Чч Шш Щщ Ьь Юю Яя'

export function StylesPage() {
  return (
    <div className="space-y-12">
      <h1 className="font-heading text-h2 sm:text-h1">Стилі</h1>

      <section className="space-y-4">
        <h2 className="font-heading text-h2">Кольори</h2>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {colors.map(({ name, className }) => (
            <li key={name}>
              <div
                className={`h-20 rounded-14 border border-line ${className}`}
              />
              <p className="mt-2 text-small">{name}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-6">
        <h2 className="font-heading text-h2">Заголовки · Unbounded</h2>
        {headings.map(({ name, className }) => (
          <div key={name}>
            <p className="text-small text-dim">{name}</p>
            <p className={`font-heading ${className}`}>Ґанок, їжак, єнот</p>
          </div>
        ))}
        <p className="font-heading text-h3">{alphabet}</p>
      </section>

      <section className="space-y-6">
        <h2 className="font-heading text-h2">Текст · Onest</h2>
        {texts.map(({ name, className }) => (
          <div key={name}>
            <p className="text-small text-dim">{name}</p>
            {weights.map((weight) => (
              <p
                key={weight.name}
                className={`${className} ${weight.className}`}
              >
                {weight.name}: ґрунт, єдність, їжа, об’єм, 7 × 8 = 56
              </p>
            ))}
          </div>
        ))}
        <p>{alphabet}</p>
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-h2">Скруглення</h2>
        <div className="flex flex-wrap gap-4">
          <div className="rounded-10 bg-blue p-6 text-white">rounded-10</div>
          <div className="rounded-14 bg-yel p-6">rounded-14</div>
        </div>
      </section>
    </div>
  )
}
