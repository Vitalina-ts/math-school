import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refusalText } from '../src/lib/errorText.ts'

test('відмову бази українською показуємо, технічний текст замінюємо', () => {
  assert.equal(
    refusalText('Цю роботу вже надіслано.', 'Увійдіть.'),
    'Цю роботу вже надіслано.',
  )
  assert.equal(
    refusalText('permission denied for function submit_work', 'Увійдіть.'),
    'Увійдіть.',
  )
})
