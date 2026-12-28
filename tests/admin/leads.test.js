import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  groupByTab,
  leadStatuses,
} from '../../src/features/admin-leads/leadStatus.ts'
import { leadSummary } from '../../src/features/admin-leads/leadText.ts'
import { formatDateTime } from '../../src/lib/dates.ts'
import { createEmptyDatabase } from '../access/db.js'

test('кожен статус у своїй вкладці', () => {
  const leads = Object.keys(leadStatuses).map((status) => ({ status }))
  const groups = groupByTab(leads)
  const statuses = (tab) => groups[tab].map(({ status }) => status)
  assert.deepEqual(statuses('open'), [
    'new',
    'contacted',
    'trial_scheduled',
    'trial_done',
    'agreeing_terms',
  ])
  assert.deepEqual(statuses('rejected'), ['rejected'])
  assert.deepEqual(statuses('paused'), ['paused'])
  assert.deepEqual(statuses('finished'), ['active'])
})

test('статуси на сайті ті самі, що в базі', async () => {
  const pg = await createEmptyDatabase()
  const { rows } = await pg.query(
    `select unnest(enum_range(null::lead_status))::text as status`,
  )
  await pg.close()
  assert.deepEqual(
    rows.map(({ status }) => status).sort(),
    Object.keys(leadStatuses).sort(),
  )
})

test('час за Києвом, взимку й улітку', () => {
  const now = new Date('2026-12-28T22:30:00Z') // у Києві вже 29 грудня
  assert.equal(formatDateTime('2026-12-28T22:05:00Z', now), 'сьогодні, 00:05')
  assert.equal(formatDateTime('2026-12-28T21:55:00Z', now), '28.12.2026, 23:55')
  assert.equal(formatDateTime('2026-07-01T09:00:00Z', now), '01.07.2026, 12:00')
})

test('короткий опис заявки', () => {
  assert.equal(
    leadSummary({ grade: 7, format: 'individual' }),
    '7 клас, індивідуально',
  )
  assert.equal(leadSummary({ grade: null, format: 'group' }), 'у групі')
  assert.equal(
    leadSummary({ grade: null, format: null }),
    'Клас і формат не вказано',
  )
})
