import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { balloons, harness, question, start } from './helpers'

test('сайт не звертається до чужих адрес, KaTeX — лише для формул', async ({
  page,
}) => {
  const urls: string[] = []
  const errors: string[] = []
  page.on('request', (request) => urls.push(request.url()))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  expect(
    urls.filter((url) => /PlayPage|Balloons|Train|Departure/.test(url)),
  ).toEqual([])
  await start(page, '/play/demo')
  expect(urls.filter((url) => /formula|KaTeX/i.test(url))).toEqual([])
  await start(page, '/play/fractions')
  await expect(page.locator('main ul .katex')).toHaveCount(4)
  expect(urls.some((url) => /formula/.test(url))).toBe(true)
  await page.evaluate(() => document.fonts.ready)

  const origins = new Set(
    urls
      .filter((url) => !url.startsWith('data:'))
      .map((url) => new URL(url).origin),
  )
  expect([...origins]).toEqual(['http://localhost:4174'])
  expect(errors).toEqual([])
})

test('гра триває, якщо інтернет зник після початку', async ({
  page,
  context,
}) => {
  await start(page)
  await context.setOffline(true)
  await page.keyboard.press('1')
  await expect(page.getByText(/^(Правильно!|Неправильно)$/)).toBeVisible()
})

test('без KaTeX запис формули лишається читабельним', async ({ page }) => {
  await page.route(/formula/, (route) => route.abort())
  await start(page, '/play/fractions')
  await expect(question(page)).toHaveText('{1/2} + {1/4} = ?')
  await expect(balloons(page)).toHaveCount(4)
})

test('у збірці немає пробного шаблону, чужих адрес і ключів', () => {
  const folder = 'dist/assets/'
  const code = readdirSync(folder)
    .filter((name) => /\.(js|css)$/.test(name))
    .map((name) => readFileSync(folder + name, 'utf8'))
    .join('\n')
  expect(code).not.toMatch(/Пробний шаблон|Обкладинка проби|Везти/)
  expect(code).not.toMatch(/supabase|service_role|googleapis|jsdelivr|unpkg/i)
  expect(code).not.toMatch(/url\(["']?https?:/)
})

test('вибрана тема лишається після оновлення й не блимає', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Темна тема' }).click()
  await expect(html).toHaveClass(/dark/)
  // Без головного скрипта: тему має поставити theme.js до показу сторінки.
  await page.route(/assets\/index-.*\.js/, (route) => route.abort())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(html).toHaveClass(/dark/)
})

test('без вибору тема така, як у системі', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('невідома адреса й невідома гра', async ({ page }) => {
  await page.goto('/kimnaty')
  await expect(question(page)).toHaveText('Такої сторінки немає')
  await page.goto('/play/probe')
  await expect(question(page)).toHaveText('Гру не знайдено')
  await page.getByRole('link', { name: 'На головну' }).click()
  await expect(page).toHaveURL('/')
})

test('завантаження, відмова з повтором і зламаний шаблон', async ({ page }) => {
  await page.goto(harness('page=waiting'))
  await expect(page.getByRole('status')).toHaveText('Завантаження…')
  await page.goto(harness('page=failed'))
  await expect(question(page)).toHaveText('Гра не завантажилася')
  await page.getByRole('button', { name: 'Спробувати ще раз' }).click()
  await expect(question(page)).toHaveText('Таблиця множення')
  await page.goto(harness('template=broken'))
  await page.getByRole('button', { name: 'Почати гру' }).click()
  await expect(question(page)).toHaveText('Сторінка не відкрилася')
})
