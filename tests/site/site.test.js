import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home } from '../../src/content/home.ts'
import {
  contactList,
  emptyItem,
  findErrors,
  homeSite,
  isSameSite,
  photoPaths,
  readSite,
  startSite,
  trimSite,
} from '../../src/features/site/site.ts'

const copy = (change) => {
  const site = JSON.parse(JSON.stringify(startSite))
  change?.(site)
  return site
}

test('редактор починає з текстів сайту, але без вигаданих контактів', () => {
  assert.deepEqual(startSite.prices, home.prices)
  assert.deepEqual(contactList(startSite.contacts), [])
  assert.doesNotMatch(JSON.stringify(startSite), /текст від школи/)
  assert.deepEqual(findErrors(startSite), {})
})

test('без бази головна показує саме тексти з home.ts', () => {
  assert.deepEqual(homeSite.hero, home.hero)
  assert.deepEqual(homeSite.benefits.items, home.benefits.items)
  assert.deepEqual(homeSite.teachers.items, [])
})

test('збережене читається однаково, хоч би як база впорядкувала ключі', () => {
  const reversed = Object.fromEntries(Object.entries(copy()).reverse())
  assert.deepEqual(readSite(reversed), readSite(startSite))
  assert.ok(isSameSite(reversed, startSite))
  assert.ok(
    !isSameSite(
      copy((site) => (site.hero.title = 'Інше')),
      startSite,
    ),
  )
})

test('зламане збережене не показуємо', () => {
  for (const bad of [
    null,
    [],
    'текст',
    {},
    copy((site) => delete site.prices),
    copy((site) => (site.hero.title = 5)),
    copy((site) => (site.prices.items = {})),
    copy((site) => (site.prices.items = [null])),
    copy((site) => (site.benefits.photo = null)),
    copy((site) => (site.benefits.photo.path = 5)),
    copy((site) => (site.teachers.items = [{ name: 'А', about: 'Б' }])),
  ])
    assert.equal(readSite(bad), null, JSON.stringify(bad))
})

test('публікація вимагає обовʼязкових полів і опису фото', () => {
  const errors = findErrors(
    copy((site) => {
      site.hero.title = '  '
      site.hero.note = ''
      site.benefits.photo = { path: 'a', alt: ' ' }
      site.prices.items[1].price = ''
      site.prices.items[1].text = ''
      site.teachers.items = [emptyItem('teachers')]
      site.contacts.phone = 'дзвоніть'
      site.contacts.email = 'school'
    }),
  )
  // Порядок важливий: фокус стає на перше поле.
  assert.deepEqual(Object.keys(errors), [
    'hero.title',
    'benefits.photo',
    'teachers.0.name',
    'teachers.0.about',
    'prices.1.price',
    'contacts.phone',
    'contacts.email',
  ])
})

test('контакти відкриваються натисканням', () => {
  const contacts = {
    title: 'Контакти',
    phone: '+380 (44) 000-00-00',
    telegram: '@math_test',
    email: 'school@example.test',
  }
  assert.deepEqual(
    contactList(contacts).map(({ href }) => href),
    [
      'tel:+380440000000',
      'https://t.me/math_test',
      'mailto:school@example.test',
    ],
  )
  assert.equal(contactList({ ...contacts, email: ' ' }).length, 2)
})

test('неправильний контакт не стає посиланням', () => {
  const [phone, telegram, email] = contactList({
    title: '',
    phone: 'javascript:alert(1)',
    telegram: 'x/../../evil',
    email: 'a@b.c?bcc=other@b.c',
  })
  for (const contact of [phone, telegram, email])
    assert.equal(contact.href, undefined, contact.text)
})

test('зайві пробіли прибираємо, фото знаходимо всі', () => {
  const site = copy((draft) => {
    draft.hero.title = '  Назва '
    draft.benefits.photo.path = 'a'
    draft.teachers.items = [
      { name: ' Ім ', about: 'Текст', photo: { path: 'b', alt: '' } },
      { name: 'Ім', about: 'Текст', photo: { path: null, alt: '' } },
    ]
  })
  const ready = trimSite(site)
  assert.equal(ready.hero.title, 'Назва')
  assert.equal(ready.teachers.items[0].name, 'Ім')
  assert.equal(ready.teachers.items[1].photo.path, null)
  assert.deepEqual(photoPaths(ready), ['a', 'b'])
})
