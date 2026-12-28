# Math School

Фронтенд освітньої платформи з математики.

## Локальний запуск

Потрібні Node.js 24 LTS і npm 11.

```sh
npm ci
npm run dev
```

Без бази сайт запускається, але увійти не можна. Як її створити, описано нижче.

## Перевірки

| Команда                | Призначення                                 |
| ---------------------- | ------------------------------------------- |
| `npm run typecheck`    | Перевірка типів TypeScript                  |
| `npm run lint`         | Перевірка коду ESLint                       |
| `npm run format:check` | Перевірка форматування Prettier             |
| `npm run format`       | Форматування файлів Prettier                |
| `npm run build`        | Перевірка типів і створення збірки в `dist` |
| `npm test`             | Тести: доступ до бази, вхід і заявки        |
| `npm run db:reset`     | Створити тестову базу з нуля                |
| `npm run db:stop`      | Зупинити тестову базу                       |
| `npm run preview`      | Локальний запуск збірки з `dist`            |

## Структура

- `src/components` — спільні компоненти.
- `src/pages` — сторінки маршрутів.
- `src/lib` — спільні утиліти.
- `src/features` — модулі функціональності.

## База даних

Таблиці описано в [AGENTS.md](AGENTS.md), правила доступу — у [docs/access.md](docs/access.md). Обидва створюють міграції в `supabase/migrations`.

### Тестова база однією командою

Потрібен запущений Docker Desktop. Перший запуск завантажує Supabase і триває довше.

```sh
npm run db:reset
```

Команда видаляє локальну базу Math School, створює її з нуля і додає вигаданих людей, уроки, домашки та заявки з `supabase/seed.sql`. Вона працює лише на цьому компʼютері й не підключається до баз у хмарі Supabase.

Один раз скопіюйте `.env.example` у `.env.local` і вставте адресу та ключ із `npx supabase status`: `Project URL` і `Publishable`. Потім перезапустіть `npm run dev`.

### Тестові входи

Пароль для всіх: `math-school-test`

| Роль          | Пошта                   | Хто це                             |
| ------------- | ----------------------- | ---------------------------------- |
| Адміністратор | `admin@example.test`    | бачить усе                         |
| Викладач      | `teacher1@example.test` | веде учнів 1 і 2                   |
| Викладач      | `teacher2@example.test` | веде учня 3 і групу                |
| Учень         | `student1@example.test` | індивідуально, нові домашки        |
| Учень         | `student2@example.test` | індивідуально, роботу повернули    |
| Учень         | `student3@example.test` | індивідуально, роботу оцінили      |
| Учень         | `student4@example.test` | у групі, домашку ще не здано       |
| Учень         | `student5@example.test` | у групі, робота чекає на перевірку |
| Учень         | `student6@example.test` | у групі, роботу оцінили            |

Ці входи й дані ніколи не додавайте в основну базу. Для неї використовуйте лише міграції, без `seed.sql`.

### Форма заявки

Один раз скопіюйте `supabase/functions/.env.example` у `supabase/functions/.env`, а рядок `VITE_TURNSTILE_SITE_KEY` із `.env.example` — у `.env.local`. Потім виконайте `npm run db:stop` і `npm run db:reset`. Це відкриті тестові ключі Cloudflare, вони пропускають усіх.

Надіслані заявки видно в таблиці `leads`: http://127.0.0.1:54323. Після зміни коду в `supabase/functions` теж перезапустіть базу.

### Листи

Локальна база не надсилає листів на справжню пошту. Листи для відновлення пароля й запрошення відкривайте в тестовій скриньці: http://127.0.0.1:54324

Після зміни `supabase/config.jsonc` або листів у `supabase/templates` перезапустіть базу: `npm run db:stop`, потім `npm run db:reset`.

### Тести доступу

`npm test` створює окрему базу в памʼяті й перевіряє доступ запитами від кожної ролі. Docker, інтернет і ключі не потрібні. Після кожної зміни таблиць або правил запускайте тести й оновлюйте таблицю доступу.

## Cloudflare Pages

Для проєкту, підключеного до GitHub, вкажіть гілку `main`, команду `npm run build` і вихідну теку `dist`. Для збірки задайте `NODE_VERSION=24` у Preview і Production.

Пряме посилання `/about` перевіряє маршрутизацію SPA. Cloudflare Pages передає внутрішні адреси застосунку, коли в корені `dist` немає `404.html`.

Для входу додайте `VITE_SUPABASE_URL` і `VITE_SUPABASE_PUBLISHABLE_KEY`: у Preview — від тестового проєкту Supabase, у Production — від основного. Секретний ключ (`sb_secret_…` або `service_role`) у ці змінні не вставляйте.

У хмарному проєкті Supabase для відновлення пароля налаштуйте розділ Authentication:

1. URL Configuration: адреса сайту в Site URL і `https://адреса-сайту/new-password` у Redirect URLs.
2. Email Templates → Reset Password: тема й текст із `supabase/templates/recovery.html`. Стандартний лист із цим сайтом не працює.
3. Вимкніть самостійну реєстрацію: акаунти створює адміністратор.
4. Email Templates → Invite user: тема «Запрошення до Math School» і текст із `supabase/templates/invite.html`. Посилання веде на адресу із Site URL.
5. Підключіть власну пошту в SMTP Settings: стандартна пошта Supabase не надсилає листів стороннім людям.
6. Опублікуйте функцію запрошень: `npx supabase functions deploy invite-user`. Окремих ключів вона не потребує.

Фото на головній (`src/assets/images/lesson.webp`) — обрізаний знімок з [Unsplash](https://unsplash.com/photos/young-boy-studies-at-a-laptop-and-notebook-qPl8Qy8NPyY), ліцензія Unsplash License.

Для форми заявки:

1. У Cloudflare створіть віджет Turnstile для адреси сайту. Site Key додайте в Cloudflare Pages як `VITE_TURNSTILE_SITE_KEY`.
2. Secret Key додайте лише в Supabase: Edge Functions → Secrets, назва `TURNSTILE_SECRET_KEY`. Тестовий ключ у хмарі не використовуйте: він вимикає захист.
3. Застосуйте міграції та опублікуйте функцію: `npx supabase functions deploy create-lead`.

Доки цих змінних немає, замість форми сайт показує «Форма ще не працює».

Картинка для соцмереж (`public/og.png`) потребує повної адреси сайту. Без налаштувань збірка бере адресу, яку дає Cloudflare. Коли зʼявиться власний домен, додайте в Production змінну `VITE_SITE_URL`, наприклад `https://адреса-сайту`.

Публічні змінні налаштовуйте окремо для Preview і Production. Значення `VITE_*` доступні у браузерній збірці, тому секретні ключі в них зберігати не можна.
