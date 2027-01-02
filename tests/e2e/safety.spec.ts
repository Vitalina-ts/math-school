import { expect, test, type Page } from '@playwright/test'
import {
  button,
  drafts,
  field,
  put,
  save,
  savedGame,
  status,
  stored,
  tasks,
  uploadCopy as upload,
} from './editor.helpers'
import { question } from './helpers'

/** Дефекти, знайдені незалежним рев'ю конструктора. */

const accept = (page: Page) =>
  page.on('dialog', (dialog) => void dialog.accept())

test('набір видалили, поки вікно відкрите: гра без завдань не зʼявляється', async ({
  page,
  context,
}) => {
  const mine = savedGame('Є тут')
  const added = { ...savedGame('З файлу').game, setId: mine.set.id }
  await put(page, [mine])
  await page.goto('/teach/games')
  await upload(page, [], [added])
  await expect(page.getByRole('dialog')).toContainText('нових 1')
  const other = await context.newPage()
  await other.goto('/kimnaty')
  await other.evaluate(
    (keys) => keys.forEach((key) => localStorage.removeItem(key)),
    [
      `math-studio:v1:game:${mine.game.id}`,
      `math-studio:v1:set:${mine.set.id}`,
    ],
  )
  await expect(page.getByRole('article', { includeHidden: true })).toHaveCount(
    0,
  )
  await button(page, 'Відновити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(await stored(page)).toEqual([])
})

test('власна гра з номером прикладу відкриває саме себе', async ({ page }) => {
  const own = savedGame('Моя, не приклад')
  own.game.id = 'demo'
  const old = savedGame('Старе посилання')
  await put(page, [own, old])
  await page.goto(`/play/${old.game.id}`)
  await expect(question(page)).toHaveText('Старе посилання')
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Запустити\s*: Моя/ }).click()
  await expect(question(page)).toHaveText('Моя, не приклад')
  await page.goto('/teach/games/demo')
  await page
    .getByRole('navigation', { name: 'Кроки' })
    .getByRole('button', { name: 'Правила' })
    .click()
  await button(page, 'Запустити').click()
  await expect(question(page)).toHaveText('Моя, не приклад')
  // А приклад із головної лишається прикладом.
  await page.goto('/')
  await page
    .getByRole('link', { name: /^Таблиця множення/ })
    .first()
    .click()
  await expect(question(page)).toHaveText('Таблиця множення')
})

test('дві вкладки не затирають чернеток одна одної', async ({
  page,
  context,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  const other = await context.newPage()
  const url = `/teach/games/${data.game.id}`
  await page.goto(url)
  await other.goto(url)
  await field(page, 'Умова').fill('Перша вкладка')
  await status(page, /Чернетку записано/)
  await field(other, 'Умова').fill('Друга вкладка')
  await status(other, /Чернетку записано/)
  expect(await drafts(page)).toHaveLength(2)

  // Третя відкидає чужу чернетку, але жива вкладка записує її знову.
  const third = await context.newPage()
  await third.goto(url)
  await button(third, 'Відкинути').click()
  await expect(third.getByRole('dialog')).toBeVisible()
  await expect.poll(() => drafts(page)).toHaveLength(2)
  await third.close()

  accept(page)
  accept(other)
  await page.close({ runBeforeUnload: false })
  await other.close({ runBeforeUnload: false })
  const back = await context.newPage()
  accept(back)
  await back.goto(url)
  const found: string[] = []
  await button(back, 'Відновити').click()
  found.push(await field(back, 'Умова').inputValue())
  await save(back)
  // Друга чернетка не зникла разом із першою.
  expect(await drafts(back)).toHaveLength(1)
  await back.reload()
  await button(back, 'Відновити').click()
  found.push(await field(back, 'Умова').inputValue())
  expect(found.sort()).toEqual(['Друга вкладка', 'Перша вкладка'])
  // Вона давніша за збережену гру, тож мовчки поверх неї не лягає.
  await button(back, 'Зберегти').click()
  await expect(back.getByRole('dialog')).toContainText('в іншій вкладці')
  await button(back, 'Замінити').click()
  await status(back, /^Збережено/)
  expect(await drafts(back)).toEqual([])
})

test('пропущені записи копії названо разом із причиною ще до згоди', async ({
  page,
}) => {
  const good = savedGame('Ціла')
  const lives = savedGame('Забагато життів')
  lives.game.settings.lives = 99
  const orphan = savedGame('Без набору')
  const long = savedGame('Довга умова', [tasks[0], { text: 'я'.repeat(201) }])
  await page.goto('/teach/games')
  await upload(
    page,
    [good.set, lives.set, long.set, good.set],
    [good.game, lives.game, orphan.game, long.game],
  )
  const dialog = page.getByRole('dialog')
  for (const [name, reason] of [
    ['Гра «Забагато життів»', 'правила'],
    ['Гра «Без набору»', 'завдань немає'],
    ['Гра «Довга умова»', 'набір теж пропущено'],
    ['Набір «Довга умова»', 'завдання 2'],
    ['Набір «Ціла»', 'повторює номер'],
  ])
    await expect(
      dialog.getByRole('listitem').filter({ hasText: name }),
    ).toContainText(reason)
  expect(await stored(page)).toEqual([])
  await button(page, 'Відновити').click()
  await status(page, 'Відновлено: ігор 1, наборів 2.')
})

test('вікно, відкрите одразу після закритого, не зникає саме', async ({
  page,
}) => {
  const data = savedGame('Гра')
  await put(page, [data])
  await page.goto('/teach/games')
  await page.getByRole('link', { name: /^Змінити/ }).click()
  await field(page, 'Умова').fill('Нове')
  await page.getByRole('link', { name: 'Мої ігри' }).first().click()
  for (let i = 0; i < 6; i++) {
    // «Залишитися» й одразу «Назад» браузера: швидше за людину.
    await button(page, 'Залишитися').evaluate((one: HTMLButtonElement) => {
      one.click()
      history.back()
    })
    await page.waitForTimeout(150)
    await expect(button(page, 'Залишитися')).toBeVisible()
  }
})

test('підтверджений імпорт зберігає новішу правку з іншої вкладки', async ({
  page,
  context,
}) => {
  const mine = savedGame('Початкова')
  await put(page, [mine])
  await page.goto('/teach/games')
  await upload(page, [], [{ ...mine.game, title: 'З файлу' }])
  await page.getByRole('radio', { name: /Замінити моїми/ }).check()
  await button(page, 'Відновити').click()
  await expect(page.getByRole('dialog')).toContainText('З файлу')
  const other = await context.newPage()
  await other.goto('/teach/games')
  await put(other, [
    {
      ...mine,
      game: { ...mine.game, title: 'Новіша', revision: mine.game.revision + 1 },
    },
  ])
  await expect(page.getByText('Новіша', { exact: true })).toBeAttached()
  await button(page, 'Замінити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(JSON.stringify(await stored(page))).toContain('Новіша')
})

test('запис, імпорт і видалення чекають на одне блокування бібліотеки', async ({
  page,
  context,
}) => {
  const origin = 'http://localhost:5175'
  const url = origin + '/tests/harness/index.html'
  await page.goto(url)
  const other = await context.newPage()
  await other.goto(url)
  const owner = savedGame('Початкова')
  await put(page, [owner])
  const release = await page.evaluateHandle(async () => {
    let release!: () => void
    const gate = new Promise<void>((done) => {
      release = done
    })
    await new Promise<void>((ready) => {
      void navigator.locks.request('math-studio:v1:library', async () => {
        ready()
        await gate
      })
    })
    return release
  })
  try {
    const operations = other.evaluate(async ({ game, set }) => {
      const source = '/src/data/localRepository.ts'
      const { createLocalRepository } = (await import(
        source
      )) as typeof import('../../src/data/localRepository')
      const repository = createLocalRepository()
      return await Promise.all([
        repository.save({ game: { ...game, title: 'Новіша' } }),
        repository.importAll({
          games: [{ ...game, title: 'З файлу' }],
          sets: [],
          needs: [{ id: set.id, revision: set.revision }],
        }),
        repository.removeSet(set),
      ])
    }, owner)
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await navigator.locks.query()).pending?.filter(
              ({ name }) => name === 'math-studio:v1:library',
            ).length,
        ),
      )
      .toBe(3)
    expect(JSON.stringify(await stored(page))).toContain('Початкова')
    await release.evaluate((unlock) => unlock())
    const [save, imported, removed] = await operations
    expect(save.ok).toBe(true)
    expect(imported).toEqual({ ok: false, problem: 'conflict' })
    expect(removed).toEqual({ ok: false, problem: 'used' })
    expect(JSON.stringify(await stored(page))).toContain('Новіша')
  } finally {
    await release.evaluate((unlock) => unlock())
    await release.dispose()
  }
})

test('заміна: справжня назва, одне натискання, одне повідомлення', async ({
  page,
  context,
}) => {
  const mine = savedGame('Моя назва')
  await put(page, [mine])
  await page.goto('/teach/games')
  const before = await stored(page)
  const dialog = page.getByRole('dialog')
  const open = async () => {
    await upload(page, [], [{ ...mine.game, title: 'Назва у файлі' }])
    await page.getByRole('radio', { name: /Замінити моїми/ }).check()
  }
  await open()
  // Подвійне натискання лише відкриває підтвердження.
  await button(page, 'Відновити').dblclick()
  await expect(dialog).toContainText('Замінити ваші версії?')
  await expect(dialog.getByRole('listitem')).toHaveText(
    'Гра «Моя назва» (у файлі — «Назва у файлі»)',
  )
  expect(await stored(page)).toEqual(before)

  // Інша вкладка тримає блокування: відповідь затримується.
  const other = await context.newPage()
  await other.goto('/teach/games')
  const release = await other.evaluateHandle(async () => {
    let release!: () => void
    const gate = new Promise<void>((done) => (release = done))
    await new Promise<void>((taken) => {
      void navigator.locks.request('math-studio:v1:library', () => {
        taken()
        return gate
      })
    })
    return release
  })
  await button(page, 'Замінити').click()
  // Поки запис чекає, ні повтор, ні Esc нічого не змінюють.
  await dialog.getByRole('button').first().click({ force: true })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('listitem')).toHaveCount(1)
  expect(await stored(page)).toEqual(before)
  await release.evaluate((unlock) => unlock())
  await status(page, 'Відновлено: ігор 1')
  await expect(dialog).toBeHidden()
  const text = JSON.stringify(await stored(page))
  expect(text).toContain('Назва у файлі')
  expect(text).toContain('\\"revision\\":2')
  // Відповідь на зайвий запис прийшла б слідом.
  await page.waitForTimeout(300)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('список заміни не міняється, коли запис видалили в іншій вкладці', async ({
  page,
  context,
}) => {
  const mine = savedGame('Моя назва')
  await put(page, [mine])
  await page.goto('/teach/games')
  await upload(page, [], [{ ...mine.game, title: 'Назва у файлі' }])
  await page.getByRole('radio', { name: /Замінити моїми/ }).check()
  await button(page, 'Відновити').click()
  const item = page.getByRole('dialog').getByRole('listitem')
  await expect(item).toContainText('«Моя назва»')
  const other = await context.newPage()
  await other.goto('/teach/games')
  await other.evaluate(
    (key) => localStorage.removeItem(key),
    `math-studio:v1:game:${mine.game.id}`,
  )
  await expect(page.getByRole('article')).toHaveCount(0)
  await expect(item).toContainText('«Моя назва»')
  await button(page, 'Замінити').click()
  await expect(page.getByRole('alert')).toContainText('Нічого не змінено')
  expect(JSON.stringify(await stored(page))).not.toContain('Назва у файлі')
})

test('гру, змінену в іншій вкладці, видаляє лише нова згода', async ({
  page,
  context,
}) => {
  const mine = savedGame('Стара')
  await put(page, [mine, savedGame('Інша')])
  await page.goto('/teach/games')
  const other = await context.newPage()
  await other.goto('/teach/games')
  const remove = async (name: string) => {
    await button(page, `Ще дії: ${name}`).click()
    await button(page, 'Видалити').click()
  }
  const dialog = page.getByRole('dialog')
  const game = { ...mine.game, title: 'Новіша', revision: 2 }

  await remove('Стара')
  await put(other, [{ ...mine, game }])
  await expect(page.getByText('Новіша', { exact: true })).toBeAttached()
  // Друге натискання того самого подвійного — ще не згода.
  await dialog.getByRole('button', { name: 'Видалити' }).dblclick()
  await expect(dialog).toContainText('змінили в іншій вкладці')
  await expect(dialog).toContainText('«Новіша»')
  expect(JSON.stringify(await stored(page))).toContain('Новіша')

  // Разом із завданнями: їх теж могли змінити.
  await dialog.getByRole('checkbox').check()
  const set = { ...mine.set, title: 'Нові завдання', revision: 2 }
  await put(other, [{ game, set }])
  // Вікно того самого розміру: друге натискання влучає в ту саму кнопку.
  const box = (await dialog
    .getByRole('button', { name: 'Видалити' })
    .boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (const clickCount of [1, 2]) {
    await page.mouse.down({ clickCount })
    await page.mouse.up({ clickCount })
    await page.waitForTimeout(150)
  }
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  expect(JSON.stringify(await stored(page))).toContain('Нові завдання')
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Видалити' }).click()
  await status(page, 'Гру «Новіша» видалено.')
  expect(await stored(page)).toHaveLength(2)

  // Гру вже видалили: хибного «видалено» немає.
  await remove('Інша')
  await other.evaluate(() => localStorage.clear())
  await dialog.getByRole('button', { name: 'Видалити' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('alert')).toContainText('вже видалили')
})

test('набір, змінений в іншій вкладці, видаляє лише нова згода', async ({
  page,
  context,
}) => {
  const { game, set } = savedGame('Завдання')
  await put(page, [{ game, set }])
  await page.evaluate(
    (key) => localStorage.removeItem(key),
    `math-studio:v1:game:${game.id}`,
  )
  await page.goto('/teach/sets')
  await button(page, 'Ще дії: Завдання').click()
  await button(page, 'Видалити').click()
  const other = await context.newPage()
  await other.goto('/teach/sets')
  await other.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [
      `math-studio:v1:set:${set.id}`,
      JSON.stringify({ ...set, title: 'Нові', revision: 2 }),
    ],
  )
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Видалити' })
  await confirm.click()
  await expect(dialog).toContainText('змінили в іншій вкладці')
  expect(JSON.stringify(await stored(page))).toContain('Нові')
  await confirm.click()
  await status(page, 'Набір «Нові» видалено.')
  expect(await stored(page)).toHaveLength(0)
})

test('одночасні правка, видалення й відновлення: перемагає рівно одне', async ({
  page,
  context,
}) => {
  const url = 'http://localhost:5175/tests/harness/index.html'
  await page.goto(url)
  const other = await context.newPage()
  await other.goto(url)
  type Action = 'save' | 'remove' | 'import'
  const act = (tab: Page, action: Action, data: ReturnType<typeof savedGame>) =>
    tab.evaluate(
      async ({ action, data: { game, set } }) => {
        const path: string = '/src/data/localRepository.ts'
        const { createLocalRepository } = (await import(
          /* @vite-ignore */ path
        )) as typeof import('../../src/data/localRepository')
        const repository = createLocalRepository()
        const title = action
        const result = await (action === 'save'
          ? repository.save({ game: { ...game, title } })
          : action === 'remove'
            ? repository.removeGame(game)
            : repository.importAll({
                games: [{ ...game, title }],
                sets: [],
                needs: [{ id: set.id, revision: set.revision }],
              }))
        return result.ok
      },
      { action, data },
    )
  for (let round = 0; round < 18; round++) {
    const pairs: [Action, Action][] = [
      ['save', 'remove'],
      ['import', 'remove'],
      ['save', 'import'],
    ]
    const [one, two] = pairs[round % 3]
    const [left, right] = round % 2 ? [other, page] : [page, other]
    const data = savedGame('Початкова')
    await put(page, [data])
    const done = await Promise.all([
      act(left, one, data),
      act(right, two, data),
    ])
    expect(done.filter(Boolean), `${one} і ${two}`).toHaveLength(1)
    const winner = done[0] ? one : two
    const now = (await stored(page)).find(([key]) => key.includes(data.game.id))
    if (winner === 'remove') expect(now).toBeUndefined()
    else expect(now?.[1]).toContain(`"title":"${winner}"`)
  }
})

test('дві вкладки пишуть навперемінно, і жодна правка не губиться', async ({
  page,
  context,
}) => {
  const url = 'http://localhost:5175/tests/harness/index.html'
  await page.goto(url)
  const other = await context.newPage()
  await other.goto(url)
  const { game, set } = savedGame('Початкова')
  await put(page, [{ game, set }])
  const write = (tab: Page, start: number) =>
    tab.evaluate(
      async ({ game, start }) => {
        const path: string = '/src/data/localRepository.ts'
        const { createLocalRepository } = (await import(
          /* @vite-ignore */ path
        )) as typeof import('../../src/data/localRepository')
        const repository = createLocalRepository()
        // Обидві вкладки починають за ту саму мить.
        await new Promise((go) => setTimeout(go, start - Date.now()))
        for (let saved = 0; saved < 40;) {
          const now = (await repository.getGame(game.id))!.game
          if ((await repository.save({ game: now })).ok) saved++
        }
      },
      { game, start },
    )
  const start = Date.now() + 1000
  await Promise.all([write(page, start), write(other, start)])
  // Кожен запис додає до версії, яку застав: пропустив чужий — число менше.
  await expect
    .poll(async () => {
      const all = await stored(page)
      const text = all.find(([key]) => key.includes(game.id))![1]
      return (JSON.parse(text) as { revision: number }).revision
    })
    .toBe(81)
})

test('без Web Locks запис відхилено з поясненням, дані цілі', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'locks', {
      configurable: true,
      value: undefined,
    }),
  )
  await put(page, [savedGame('Початкова')])
  await page.goto('/teach/games')
  const before = JSON.stringify(await stored(page))
  await page.getByRole('link', { name: /^Змінити/ }).click()
  await field(page, 'Умова').fill('Нове')
  await button(page, 'Зберегти').click()
  await expect(page.getByRole('alert')).toContainText('Web Locks')
  // Текст учителя лишається в полі, а збережена гра — якою була.
  await expect(field(page, 'Умова')).toHaveValue('Нове')
  expect(JSON.stringify(await stored(page))).toBe(before)
})
