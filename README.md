# Math Studio

Конструктор власних математичних ігор викладача: [головна вимога](docs/product.md). Готові конструктор і чотири гри з семи. Ігри зберігаються лише в браузері, де їх створили. Незалежний продукт: без бази, ключів і файла `.env`.

## Запуск

Потрібні Node.js 24, npm 11 і Chrome (для браузерних тестів).

```sh
npm ci
npm run dev
```

Відкрийте http://localhost:5174. «Створити гру» — `/teach/games/new`, «Мої ігри» — `/teach/games`, «Набори» — `/teach/sets`.

Вбудовані приклади. «Кульки»: `/play/demo` і `/play/fractions`. «Паровозик» із тими самими завданнями: `/play/train` і `/play/train-fractions`. «Лабіринт»: `/play/maze` і `/play/maze-fractions`. «Перегони»: `/play/race` і `/play/race-fractions`. Власні ігри мають адресу `/play/my/<номер>`.

Готова збірка:

```sh
npm run build
npm run preview
```

Вона відкриється на http://localhost:4174.

## Перевірки

```sh
npm test
npm run lint
npm run format:check
npm run build
npm run test:e2e
npm audit
```

`test:e2e` перевіряє останню збірку, тож спершу `npm run build`. Якщо `npm run preview` уже запущено, тести візьмуть його; порт 5175 має бути вільний. `npm run dev` тестам не заважає. Знімки екранів лишаються в `test-results/screens`.

`node tests/mutations/run.mjs` вносить навмисні дефекти в тимчасові копії проєкту (`test-results/mutations`), показує, чи тести їх ловлять, і повторює ті самі тести на правильному коді. Потрібен після зміни важливої логіки, а не щоразу. `node tests/fingerprint.mjs` друкує відбиток коду й збірки для доказів.

## Документи

- [Головна вимога продукту](docs/product.md)
- [Як користуватися конструктором](docs/constructor.md)
- [Архітектура й рішення](docs/architecture.md)
- [Сім обовʼязкових ігор](docs/games.md)
- [Як додати гру](docs/new-template.md)
- [Проблеми й обмеження](KNOWN_ISSUES.md)
- [Докази перевірок](docs/evidence/README.md)
