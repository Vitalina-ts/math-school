import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  canAsk,
  slotsByDay,
} from '../../src/features/reschedule/rescheduleRules.ts'

const now = Date.parse('2027-01-04T10:00:00Z')
const lesson = (fields) => ({
  type: 'individual',
  status: 'planned',
  starts_at: '2027-01-06T10:00:00Z',
  ...fields,
})

test('хто може просити', () => {
  assert.equal(canAsk(lesson(), now), 'yes')
  assert.equal(
    canAsk(lesson({ starts_at: '2027-01-04T22:00:00Z' }), now),
    'yes',
  )
  assert.equal(
    canAsk(lesson({ starts_at: '2027-01-04T21:59:00Z' }), now),
    'late',
  )
  for (const fields of [
    { type: 'group' },
    { type: 'trial' },
    { status: 'cancelled' },
    { starts_at: '2027-01-04T09:59:00Z' },
  ]) {
    assert.equal(canAsk(lesson(fields), now), 'no')
  }
})

test('вільний час групується за київським днем', () => {
  // 22:30 UTC — це вже наступна доба в Києві. База віддає час зі зсувом +00:00.
  const days = slotsByDay([
    '2027-01-05T08:00:00+00:00',
    '2027-01-04T22:30:00+00:00',
    '2027-01-04T12:00:00+00:00',
  ])
  assert.deepEqual(
    [...days],
    [
      ['2027-01-04', ['2027-01-04T12:00:00+00:00']],
      [
        '2027-01-05',
        ['2027-01-04T22:30:00+00:00', '2027-01-05T08:00:00+00:00'],
      ],
    ],
  )
})
