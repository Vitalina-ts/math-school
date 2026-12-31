import assert from 'node:assert/strict'
import { test } from 'node:test'
import katex from 'katex'
import {
  hasMath,
  parseMath,
  visibleLength,
} from '../../src/features/studio/math/parseMath.ts'

const text = (value) => ({ kind: 'text', value })
const math = (value) => ({ kind: 'math', value })

test('звичайний текст і приклади без формул не змінюються', () => {
  for (const value of ['6 × 9 = ?', '0,5', 'Знижка 20%', 'a/b', '−7', '{1; 2}'])
    assert.deepEqual(parseMath(value), [text(value)], value)
  assert.deepEqual(parseMath(''), [])
})

test('простий запис стає формулою', () => {
  for (const [value, latex] of [
    ['{1/2}', '\\frac{1}{2}'],
    ['x^2', 'x^{2}'],
    ['x^(n+1)', 'x^{n+1}'],
    ['x^-1', 'x^{-1}'],
    ['a_1', 'a_{1}'],
    ['√16', '\\sqrt{16}'],
    ['√(x+1)', '\\sqrt{x+1}'],
    ['{√(2)/x^2}', '\\frac{\\sqrt{2}}{x^{2}}'],
    ['{{1/2}/3}', '\\frac{\\frac{1}{2}}{3}'],
    ['2,5^2', '2{,}5^{2}'],
    ['$\\log_2 8$', '\\log_2 8'],
  ])
    assert.deepEqual(parseMath(value), [math(latex)], value)
})

test('слова лишаються текстом, пропуски не зникають', () => {
  assert.deepEqual(parseMath('Знайдіть x: x^2 = -9 при умові'), [
    text('Знайдіть '),
    math('x: x^{2} = -9'),
    text(' при умові'),
  ])
  assert.deepEqual(parseMath('Число -5^2'), [text('Число '), math('-5^{2}')])
  assert.deepEqual(parseMath('{шлях/час}'), [
    math('\\frac{\\text{шлях}}{\\text{час}}'),
  ])
})

test('недописане лишається текстом', () => {
  for (const value of ['{1/', '{1/}', 'x^', '√(', '√()', '5$', '$$', '{{{'])
    assert.equal(hasMath(value), false, value)
})

test('KaTeX показує все, що дає розбір, і не пускає HTML', () => {
  for (const value of [
    '{1/2} + 5% # & ~ \\ $',
    '√(x≤5) ≠ π° ± ∞ · ÷ − ≥',
    '{швидкість/час}^2',
    'x^2 <script>alert(1)</script>',
    '$\\href{javascript:alert(1)}{x} \\includegraphics{x} \\htmlData{a=b}{x}$',
  ]) {
    for (const { kind, value: latex } of parseMath(value)) {
      if (kind === 'text') continue
      const html = katex.renderToString(latex, {
        throwOnError: false,
        strict: 'ignore',
        trust: false,
      })
      assert.doesNotMatch(html, /<script|<a |<img|data-a|href=/, value)
      if (!value.startsWith('$'))
        assert.doesNotMatch(html, /katex-error/, value)
    }
  }
})

test('довжина рахує видимі знаки', () => {
  assert.equal(visibleLength('{1/2}'), 2)
  assert.equal(visibleLength('x^2'), 2)
  assert.equal(visibleLength('1234'), 4)
})
