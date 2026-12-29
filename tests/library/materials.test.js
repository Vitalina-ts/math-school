import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URLSearchParams } from 'node:url'
import {
  assignedMaterials,
  changeMaterialFilters,
  findMaterials,
  noFilters,
  parseMaterial,
  readMaterialFilters,
  sameTopic,
  topicsOf,
} from '../../src/features/library/materials.ts'

const material = (id, topic, grade_from, grade_to, kind, level) => ({
  id,
  title: `Матеріал ${id}`,
  topic,
  grade_from,
  grade_to,
  kind,
  level,
  source: 'Школа',
})
const list = [
  material('пʼять', 'Дроби', 5, 6, 'notes', 'easy'),
  material('два', 'дроби', 6, 6, 'tasks', 'easy'),
  material('три', 'НМТ', 10, 11, 'test', 'hard'),
]
const find = (change) =>
  findMaterials(list, { ...noFilters, ...change }).map(({ id }) => id)

test('пошук і фільтри діють разом', () => {
  assert.deepEqual(find({}), ['пʼять', 'два', 'три'])
  assert.deepEqual(find({ q: "  П'ЯТЬ матер " }), ['пʼять'])
  assert.deepEqual(find({ q: 'нмт' }), ['три'])
  assert.deepEqual(find({ topic: 'Дроби' }), ['пʼять', 'два'])
  assert.deepEqual(find({ grade: '6' }), ['пʼять', 'два'])
  assert.deepEqual(find({ grade: '5', topic: 'дроби' }), ['пʼять'])
  assert.deepEqual(find({ grade: '6', kind: 'tasks', level: 'easy' }), ['два'])
  assert.deepEqual(find({ grade: '6', level: 'hard' }), [])
})

test('фільтри з адреси: незрозуміле відкидаємо', () => {
  const read = (search) => readMaterialFilters(new URLSearchParams(search))
  assert.deepEqual(
    read('q=+кути+&topic=НМТ&grade=11&kind=test&level=hard&page=2'),
    {
      q: 'кути',
      topic: 'НМТ',
      grade: '11',
      kind: 'test',
      level: 'hard',
      page: 2,
    },
  )
  assert.deepEqual(read('grade=13&kind=toString&level=x&page=-1'), {
    ...noFilters,
    page: 1,
  })
  assert.equal(
    changeMaterialFilters('?page=3&grade=5', { kind: 'test' }).toString(),
    'grade=5&kind=test',
  )
  assert.equal(
    changeMaterialFilters('?page=3&grade=5', { grade: '' }).toString(),
    '',
  )
})

test('одна тема не розпадається через велику літеру', () => {
  assert.deepEqual(topicsOf(list), ['Дроби', 'НМТ'])
  assert.deepEqual(topicsOf([], true), ['Алгебра', 'Геометрія', 'Дроби', 'НМТ'])
  assert.equal(sameTopic(['Дроби'], ' дроби '), 'Дроби')
  assert.equal(sameTopic(['Дроби'], ' Кути '), 'Кути')
})

test('форма матеріалу', () => {
  const form = {
    title: ' Кути ',
    topic: 'Геометрія',
    grade_from: '7',
    grade_to: '8',
    kind: 'notes',
    level: 'easy',
    source: 'Школа',
  }
  const parse = (change) =>
    parseMaterial((name) => ({ ...form, ...change })[name] ?? '')
  assert.equal(parse({}).fields.title, 'Кути')
  assert.equal(parse({}).fields.grade_to, 8)
  assert.deepEqual(Object.keys(parse({ grade_to: '6' }).errors), ['grade_to'])
  assert.equal(parse({ source: ' ' }).fields, undefined)
  assert.equal(
    Object.keys(parseMaterial(() => '').errors).length,
    Object.keys(form).length,
  )
})

test('матеріал із двох завдань учня показуємо один раз', () => {
  const work = (id, created_at, ...rows) => ({
    id,
    assignments: {
      title: id,
      created_at,
      assignment_materials: rows.map((materials) => ({ materials })),
    },
  })
  const result = assignedMaterials([
    work('старе', '2027-01-01', list[0], list[1]),
    work('нове', '2027-02-01', list[1]),
  ])
  assert.deepEqual(
    result.map(({ id, works }) => [id, works.map((row) => row.id)]),
    [
      ['два', ['нове', 'старе']],
      ['пʼять', ['старе']],
    ],
  )
})
