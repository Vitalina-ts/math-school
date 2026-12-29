import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isOverdue,
  worksToDo,
  worksWith,
} from '../../src/features/homework/workStatus.ts'
import { fitPhoto, jpegName } from '../../src/lib/photoSize.ts'

const work = (id, status, due_at = null) => ({
  id,
  status,
  assignments: { due_at },
})
const ids = (list) => list.map(({ id }) => id)

test('треба зробити: повернуті зверху, далі за терміном, без терміну в кінці', () => {
  const works = [
    work('без терміну', 'assigned'),
    work('пізніше', 'assigned', '2027-01-09T18:00:00Z'),
    work('надіслана', 'submitted', '2027-01-01T18:00:00Z'),
    work('раніше', 'assigned', '2027-01-02T18:00:00Z'),
    work('повернута', 'returned', '2027-01-20T18:00:00Z'),
    work('перевірена', 'reviewed'),
  ]
  assert.deepEqual(ids(worksToDo(works)), [
    'повернута',
    'раніше',
    'пізніше',
    'без терміну',
  ])
  assert.deepEqual(ids(worksWith(works, 'submitted')), ['надіслана'])
})

test('прострочено лише те, що ще треба здати', () => {
  const due = '2027-01-02T18:00:00Z'
  const [before, after] = [Date.parse(due) - 1, Date.parse(due) + 1]
  assert.equal(isOverdue(work('', 'assigned', due), before), false)
  assert.equal(isOverdue(work('', 'assigned', due), after), true)
  assert.equal(isOverdue(work('', 'returned', due), after), true)
  assert.equal(isOverdue(work('', 'submitted', due), after), false)
  assert.equal(isOverdue(work('', 'reviewed', due), after), false)
  assert.equal(isOverdue(work('', 'assigned'), after), false)
})

test('фото зменшується до 2000 пікселів зі збереженням пропорцій', () => {
  assert.deepEqual(fitPhoto(4032, 3024), { width: 2000, height: 1500 })
  assert.deepEqual(fitPhoto(3024, 4032), { width: 1500, height: 2000 })
  assert.deepEqual(fitPhoto(800, 600), { width: 800, height: 600 })
  assert.deepEqual(fitPhoto(10000, 1), { width: 2000, height: 1 })
})

test('стиснене фото має розширення jpg', () => {
  assert.equal(jpegName('IMG_1.HEIC'), 'IMG_1.jpg')
  assert.equal(jpegName('зошит.стор.1.png'), 'зошит.стор.1.jpg')
  assert.equal(jpegName('.png'), 'Фото.jpg')
})
