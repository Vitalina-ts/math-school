import { expect, test, type Page } from '@playwright/test'
import type { GameWithSet } from '../../src/authoring/model'
import {
  button,
  drafts,
  field,
  put,
  save,
  savedGame,
  status,
  step,
  stored,
} from './editor.helpers'

/** Дописане, поки йде збереження: не губиться й не зветься збереженим. */

const kinds = ['games', 'sets'] as const
type Kind = (typeof kinds)[number]
const dialog = (page: Page) => page.getByRole('dialog')
const texts = async (page: Page) =>
  (await stored(page))
    .filter(([key]) => key.includes(':set:'))
    .map(([, value]) => (JSON.parse(value) as GameWithSet['set']).questions)
    .map(([first]) => first.text)
    .sort()
const unsaved = (page: Page) => status(page, /^Незбережені зміни/)
const type = (page: Page, text: string) => field(page, 'Умова').fill(text)
/** Чернетка в браузері саме з цим текстом. */
const expectDraft = (page: Page, text: string) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        Object.entries(localStorage)
          .filter(([key]) => key.includes(':draft:'))
          .map(([, value]) => value as string)
          .join(),
      ),
    )
    .toContain(text)

async function open(page: Page, kind: Kind, mine = savedGame('Моя')) {
  await put(page, [mine])
  const id = kind === 'games' ? mine.game.id : mine.set.id
  await page.goto(`/teach/${kind}/${id}`)
  await expect(field(page, 'Умова')).toBeVisible()
  // Сусідня вкладка: править той самий запис і притримує збереження.
  const other = await page.context().newPage()
  await other.goto(`/teach/${kind}/${id}`)
  return other
}

/** Тримає чергу записів. Повертає, як відпустити. */
async function hold(other: Page) {
  await other.evaluate(
    () =>
      new Promise<void>((ready) => {
        void navigator.locks.request('math-studio:v1:library', () => {
          ready()
          return new Promise<void>((done) =>
            document.addEventListener('let-go', () => done(), { once: true }),
          )
        })
      }),
  )
  return {
    /** Дія вже чекає на свою чергу. */
    waiting: () =>
      expect
        .poll(() =>
          other.evaluate(
            async () => (await navigator.locks.query()).pending?.length,
          ),
        )
        .toBe(1),
    release: () =>
      other.evaluate(() => document.dispatchEvent(new Event('let-go'))),
  }
}

/** Почати дію, дописати, поки вона чекає, і дати їй завершитися. */
async function during(
  other: Page,
  start: () => Promise<void>,
  meanwhile: () => Promise<void>,
) {
  const queue = await hold(other)
  await start()
  await queue.waiting()
  await meanwhile()
  await queue.release()
}

const saveElsewhere = async (other: Page, text: string) => {
  await type(other, text)
  await save(other)
  await expect.poll(() => texts(other)).toEqual([text])
}

/** Місце скінчилося для записів, але не для чернеток. */
async function failWrites(page: Page) {
  await page.evaluate(() => {
    const put = localStorage.setItem.bind(localStorage)
    Storage.prototype.setItem = (key: string, value: string) => {
      if (/:(set|game):/.test(key) && !key.includes(':draft:'))
        throw new DOMException('', 'QuotaExceededError')
      put(key, value)
    }
  })
}

/** Конфлікт, до якого вже дописано. */
async function conflict(page: Page, other: Page) {
  await saveElsewhere(other, 'Сусідня')
  await type(page, 'Моя')
  await during(
    other,
    () => button(page, 'Зберегти').click(),
    () => type(page, 'Моя дописана'),
  )
  await expect(dialog(page)).toContainText('Змінено в іншій вкладці')
}

for (const kind of kinds) {
  test(`«Замінити» бере дописане під час збереження: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await conflict(page, other)
    await button(page, 'Замінити').click()
    await status(page, /^Збережено/)
    await expect(dialog(page)).toBeHidden()
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана')
    expect(await texts(page)).toEqual(['Моя дописана'])
    expect(await drafts(page)).toEqual([])
    await page.reload()
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана')
    await expect(dialog(page)).toBeHidden()
  })

  test(`дописане й ще новіша чужа версія: спершу нова згода: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await conflict(page, other)
    await saveElsewhere(other, 'Третя')
    await button(page, 'Замінити').click()
    await expect(dialog(page)).toContainText('змінили ще раз')
    expect(await texts(page)).toEqual(['Третя'])
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана')
    await expectDraft(page, 'Моя дописана')
    await button(page, 'Замінити').click()
    await status(page, /^Збережено/)
    expect(await texts(page)).toEqual(['Моя дописана'])
  })

  test(`звичайне збереження лишає дописане незбереженим: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await type(page, 'Моя')
    await during(
      other,
      () => button(page, 'Зберегти').click(),
      async () => {
        await type(page, 'Моя дописана')
        await expectDraft(page, 'Моя дописана')
        // Чи не зникне чернетка хоч на мить.
        await page.evaluate(() => {
          const remove = localStorage.removeItem.bind(localStorage)
          Storage.prototype.removeItem = (key: string) => {
            if (key.includes(':draft:')) document.title = 'чернетку стерто'
            remove(key)
          }
        })
      },
    )
    await expect.poll(() => texts(page)).toEqual(['Моя'])
    // Чернетка вже поверх нової версії, інакше згодом був би хибний конфлікт.
    await expectDraft(page, '"revision":2')
    await unsaved(page)
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана')
    await expectDraft(page, 'Моя дописана')
    await expect(page).not.toHaveTitle('чернетку стерто')
    await save(page)
    expect(await texts(page)).toEqual(['Моя дописана'])
    await expect.poll(() => drafts(page)).toEqual([])
  })

  test(`вікно закрили під час заміни й дописали: дописане незбережене: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await conflict(page, other)
    await during(
      other,
      () => button(page, 'Замінити').click(),
      async () => {
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toBeHidden()
        await type(page, 'Моя дописана двічі')
      },
    )
    await expect.poll(() => texts(page)).toEqual(['Моя дописана'])
    await unsaved(page)
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана двічі')
    await expectDraft(page, 'Моя дописана двічі')
    await save(page)
    expect(await texts(page)).toEqual(['Моя дописана двічі'])
  })

  test(`«Зберегти й вийти» чекає й на дописане: ${kind}`, async ({ page }) => {
    const other = await open(page, kind)
    await type(page, 'Моя')
    await during(
      other,
      () => button(page, 'Зберегти').click(),
      async () => {
        await type(page, 'Моя дописана')
        await page
          .getByRole('link', { name: /Мої ігри|Набори/ })
          .last()
          .click()
        await button(page, 'Зберегти й вийти').click()
      },
    )
    await expect(page).toHaveURL(new RegExp(`/teach/${kind}$`))
    expect(await texts(page)).toEqual(['Моя дописана'])
    expect(await drafts(page)).toEqual([])
  })

  test(`«Не зберігати» під час збереження: відкинуте не повертається: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await type(page, 'Моя')
    await during(
      other,
      () => button(page, 'Зберегти').click(),
      async () => {
        await type(page, 'Моя відкинута')
        await page
          .getByRole('link', { name: /Мої ігри|Набори/ })
          .last()
          .click()
        await button(page, 'Не зберігати').click()
        await expect(page).toHaveURL(new RegExp(`/teach/${kind}$`))
      },
    )
    await expect.poll(() => texts(page)).toEqual(['Моя'])
    // Час, за який чернетка могла б записатися.
    await page.waitForTimeout(700)
    expect(await drafts(page)).toEqual([])
  })

  test(`копія без дописаного: пояснення, текст і чернетка лишаються: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await conflict(page, other)
    const url = page.url()
    await during(
      other,
      () => button(page, 'Зберегти як копію').dblclick(),
      async () => {
        await page.keyboard.press('Escape')
        await type(page, 'Моя дописана двічі')
      },
    )
    await expect(page.getByRole('alert')).toContainText('без тексту, який ви')
    // Подвійне натискання — одна копія.
    expect(await texts(page)).toEqual(['Моя дописана', 'Сусідня'])
    await unsaved(page)
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана двічі')
    await expectDraft(page, 'Моя дописана двічі')
    expect(page.url()).toBe(url)
  })

  test(`збій і скасування не чіпають дописаного: ${kind}`, async ({ page }) => {
    const other = await open(page, kind)
    await conflict(page, other)
    await button(page, 'Скасувати').click()
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана')
    await expectDraft(page, 'Моя дописана')
    await unsaved(page)
    await button(page, 'Зберегти').click()
    await expect(dialog(page)).toBeVisible()
    await failWrites(page)
    await during(
      other,
      () => button(page, 'Замінити').click(),
      async () => {
        await page.keyboard.press('Escape')
        await type(page, 'Моя дописана двічі')
      },
    )
    await expect(page.getByRole('alert')).toContainText('скінчилося місце')
    expect(await texts(page)).toEqual(['Сусідня'])
    await unsaved(page)
    await expect(field(page, 'Умова')).toHaveValue('Моя дописана двічі')
    await expectDraft(page, 'Моя дописана двічі')
  })
}

/** Зберегти «Моя» й повернути попередній текст, поки запис чекає. */
async function revert(page: Page, other: Page) {
  const old = await field(page, 'Умова').inputValue()
  const queue = await hold(other)
  await type(page, 'Моя')
  await button(page, 'Зберегти').click()
  await queue.waiting()
  await type(page, old)
  await unsaved(page)
  return { old, release: queue.release }
}

for (const kind of kinds) {
  test(`повернули попередній текст під час запису: він незбережений: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    const { old, release } = await revert(page, other)
    await expectDraft(page, old)
    await release()
    await expect.poll(() => texts(page)).toEqual(['Моя'])
    await expectDraft(page, '"revision":2')
    await unsaved(page)
    await expect(field(page, 'Умова')).toHaveValue(old)
    await save(page)
    expect(await texts(page)).toEqual([old])
    await expect.poll(() => drafts(page)).toEqual([])
  })

  test(`повернули попередній текст і закрили вкладку: питає й береже: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    const { old, release } = await revert(page, other)
    const url = page.url()
    // Запис уже дозволено, але закриваємо, не чекаючи на нього.
    await release()
    const asked = page.waitForEvent('dialog')
    const closed = page.waitForEvent('close')
    await page.close({ runBeforeUnload: true })
    const warning = await asked
    expect(warning.type()).toBe('beforeunload')
    await warning.accept()
    await closed
    await expectDraft(other, old)
    const again = await other.context().newPage()
    await again.goto(url)
    // Запис міг не встигнути: тоді збережене й є попереднім текстом.
    if ((await texts(again))[0] !== old)
      await button(again, 'Відновити').click()
    await expect(field(again, 'Умова')).toHaveValue(old)
  })

  test(`повернули попередній текст і виходимо: спершу питання: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    const { old, release } = await revert(page, other)
    await page
      .getByRole('link', { name: /Мої ігри|Набори/ })
      .last()
      .click()
    await button(page, 'Зберегти й вийти').click()
    await release()
    await expect(page).toHaveURL(new RegExp(`/teach/${kind}$`))
    expect(await texts(page)).toEqual([old])
    expect(await drafts(page)).toEqual([])
  })

  test(`повернули попередній текст, а запис не вдався: усе як було: ${kind}`, async ({
    page,
  }) => {
    const other = await open(page, kind)
    await failWrites(page)
    const { old, release } = await revert(page, other)
    await expectDraft(page, old)
    await release()
    await expect(page.getByRole('alert')).toContainText('скінчилося місце')
    // У сховищі саме той текст, що на екрані: чернетка вже не потрібна.
    await status(page, /^Збережено/)
    await expect(field(page, 'Умова')).toHaveValue(old)
    expect(await texts(page)).toEqual([old])
    await expect.poll(() => drafts(page)).toEqual([])
  })
}

test('повернули попередній текст і запускаємо: гра чекає на нього', async ({
  page,
}) => {
  const other = await open(page, 'games')
  const { old, release } = await revert(page, other)
  await step(page, 'Правила')
  await button(page, 'Зберегти й запустити').click()
  await release()
  await expect(page).toHaveURL(/\/play\/my\//)
  expect(await texts(page)).toEqual([old])
  expect(await drafts(page)).toEqual([])
})

test('окрема копія завдань під час збереження: «Замінити» не чіпає спільних', async ({
  page,
}) => {
  const mine = savedGame('Моя')
  const neighbour = savedGame('Друга')
  const shared = {
    set: mine.set,
    game: { ...neighbour.game, setId: mine.set.id },
  }
  await put(page, [shared])
  const other = await open(page, 'games', mine)
  await saveElsewhere(other, 'Сусідня')
  await type(page, 'Моя')
  await during(
    other,
    () => button(page, 'Зберегти').click(),
    async () => {
      await button(page, 'Зробити окрему копію').click()
      await type(page, 'Моя окрема')
    },
  )
  await expect(dialog(page)).toContainText('Змінено в іншій вкладці')
  await button(page, 'Замінити').click()
  await status(page, /^Збережено/)
  expect(await texts(page)).toEqual(['Моя окрема', 'Сусідня'])
})

test('«Зберегти й запустити» під час збереження: у грі вже дописане', async ({
  page,
}) => {
  const other = await open(page, 'games')
  await type(page, 'Моя')
  await during(
    other,
    () => button(page, 'Зберегти').click(),
    async () => {
      await type(page, 'Моя дописана')
      await step(page, 'Правила')
      await button(page, 'Зберегти й запустити').click()
    },
  )
  await expect(page).toHaveURL(/\/play\/my\//)
  expect(await texts(page)).toEqual(['Моя дописана'])
  expect(await drafts(page)).toEqual([])
})
