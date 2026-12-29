import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  byAssignment,
  handled,
  toReview,
} from '../../src/features/homework/reviewLists.ts'
import {
  averageScore,
  byReviewDate,
  parseScore,
} from '../../src/features/homework/score.ts'

const work = (id, status, ...attempts) => ({
  id,
  status,
  submission_attempts: attempts.map(([score, at], i) => ({
    number: i + 1,
    score,
    submitted_at: at,
    reviewed_at: at,
  })),
})
const ids = (list) => list.map(({ id }) => id)

test('середня — за чинними оцінками перевірених робіт', () => {
  const works = [
    work('a', 'reviewed', [null, '2027-01-01'], [92, '2027-01-02']),
    work('b', 'reviewed', [77, '2027-01-03']),
    work('c', 'returned', [null, '2027-01-03']),
    work('d', 'submitted', [null, '2027-01-04']),
    work('e', 'assigned'),
  ]
  assert.equal(averageScore(works), 84.5) // (92 + 77) / 2
  assert.equal(averageScore([...works, work('f', 'reviewed', [0, ''])]), 56.3) // 169 / 3
  assert.deepEqual(ids(byReviewDate(works.slice(0, 2))), ['b', 'a'])
})

test('немає оцінок — це не нуль', () => {
  assert.equal(averageScore([]), null)
  assert.equal(averageScore([work('a', 'submitted', [null, ''])]), null)
  assert.equal(averageScore([work('a', 'reviewed', [0, ''])]), 0)
})

test('порядок спроб у відповіді не важливий', () => {
  const mixed = work('a', 'reviewed', [10, ''], [90, ''])
  mixed.submission_attempts.reverse()
  assert.equal(averageScore([mixed]), 90)
})

test('поле оцінки: лише ціле від 0 до 100', () => {
  for (const [text, score] of [
    ['0', 0],
    [' 100 ', 100],
    ['101', null],
    ['-1', null],
    ['85.5', null],
    ['', null],
    ['1e2', null],
  ])
    assert.equal(parseScore(text), score, text)
})

test('черга: раніше здана перша; перевірені — останні зверху', () => {
  const works = [
    work('пізня', 'submitted', [null, '2027-01-05']),
    work('рання', 'submitted', [null, '2027-01-02']),
    work('стара', 'reviewed', [50, '2027-01-01']),
    work('нова', 'reviewed', [60, '2027-01-03']),
  ]
  assert.deepEqual(ids(toReview(works)), ['рання', 'пізня'])
  assert.deepEqual(ids(handled(works, 'reviewed')), ['нова', 'стара'])
  assert.deepEqual(
    byAssignment([
      { id: 1, assignment_id: 'x' },
      { id: 2, assignment_id: 'y' },
      { id: 3, assignment_id: 'x' },
    ]).map(ids),
    [[1, 3], [2]],
  )
})
