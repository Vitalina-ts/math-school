import assert from 'node:assert/strict'
import test from 'node:test'
import { knownSettings } from '../../src/authoring/model.ts'
import {
  crowdOf,
  heightAt,
  lengths,
  readSigns,
  resultMs,
  shuffled,
  signsOut,
  turnAt,
} from '../../src/templates/mole/burrows.ts'
import {
  moleScale,
  planField,
  planHarvest,
} from '../../src/templates/mole/layout.ts'

const signs = ['all', 'two', 'one']

function orders(count) {
  if (count === 0) return [[]]
  return orders(count - 1).flatMap((order) =>
    Array.from({ length: count }, (_, i) => order.toSpliced(i, 0, count - 1)),
  )
}

test('кроти: за коло кожен рівно раз, одночасно не більше заданого', () => {
  for (const count of [2, 3, 4])
    for (const order of orders(count))
      for (const mode of signs) {
        const crowd = crowdOf(mode, count)
        const most = crowd ?? 2
        const round = crowd ? Math.ceil(count / crowd) : count
        const name = `${mode}, ${order}`
        let fresh = []
        for (let turn = 0; turn < 40; turn++) {
          const { up, shown } = turnAt(order, crowd, turn)
          assert.ok(up.length >= 1 && up.length <= most, name)
          assert.equal(new Set(up).size, up.length, name)
          assert.equal(new Set(shown).size, shown.length, name)
          // Стоїть лише той, чию табличку вже можна обрати.
          assert.ok(
            up.every((hole) => shown.includes(hole)),
            name,
          )
          if (crowd) {
            const before = turn ? turnAt(order, crowd, turn - 1).up : []
            assert.ok(!up.some((hole) => before.includes(hole)), name)
            fresh.push(...up)
          } else fresh.push(order[turn % count])
          if (turn % round === round - 1) {
            assert.deepEqual(
              [...fresh].sort(),
              order.toSorted(),
              `${name}: коло`,
            )
            assert.equal(shown.length, count, name)
            fresh = []
          }
        }
      }
  assert.equal(crowdOf('two', 2), 1)
  assert.equal(crowdOf('two', 3), 2)
  assert.equal(crowdOf('all', 4), undefined)
})

test('рух крота неперервний: кінець одного виходу — початок наступного', () => {
  for (const count of [2, 3, 4])
    for (const order of orders(count))
      for (const mode of signs) {
        const crowd = crowdOf(mode, count)
        for (let turn = 0; turn < 12; turn++)
          for (let hole = 0; hole < count; hole++) {
            const name = `${mode}, ${order}, ${turn}, ${hole}`
            const end = heightAt(order, crowd, turn, 1, hole)
            assert.equal(
              end,
              +turnAt(order, crowd, turn).up.includes(hole),
              name,
            )
            assert.equal(
              heightAt(order, crowd, turn + 1, 0, hole),
              end,
              `${name}: стрибок`,
            )
            // Табличок понад задане кількістю кротів не видно й посеред руху.
            if (crowd)
              for (const part of [0.1, 0.5, 0.9]) {
                const up = order.filter(
                  (one) => heightAt(order, crowd, turn, part, one) > 0,
                )
                assert.ok(up.length <= crowd, name)
              }
          }
      }
  assert.equal(signsOut(1, 3, 0.49), false)
  assert.equal(signsOut(1, 3, 0.5), true)
  assert.equal(signsOut(1, 0, 0), true)
  assert.equal(signsOut(undefined, 3, 0), true)
})

test('темп: усі таблички за 3,2, 2,5 і 1,8 с; показ — за найдовшою відповіддю', () => {
  const all = (speed) => {
    let ms = 0
    for (let turn = 0; turn < 3; turn++) {
      const { move, stand } = lengths(undefined, turn, 4, speed, 2)
      ms += move + stand
    }
    return ms + lengths(undefined, 3, 4, speed, 2).move
  }
  assert.deepEqual(['calm', 'normal', 'fast'].map(all), [3200, 2500, 1800])
  const stand = (speed, longest) => lengths(1, 2, 4, speed, longest).stand
  assert.deepEqual(
    ['calm', 'normal', 'fast'].map((speed) => stand(speed, 0)),
    [6000, 4500, 3000],
  )
  for (const speed of ['calm', 'normal', 'fast']) {
    assert.equal(stand(speed, 20) - stand(speed, 0), 1000)
    assert.equal(stand(speed, 60) - stand(speed, 0), 3000)
  }
  assert.deepEqual(
    ['calm', 'normal', 'fast'].map((speed) => resultMs(speed, true)),
    [1200, 1000, 800],
  )
  assert.equal(resultMs('fast', false), 1200)
})

test('ні місце, ні черга появи правильної відповіді не видають', () => {
  let seed = 7
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  const games = 100_000
  for (const count of [2, 3, 4]) {
    const turns = Array(count).fill(0)
    for (let game = 0; game < games; game++)
      turns[shuffled(count, random).indexOf(0)]++
    for (const one of turns)
      assert.ok(Math.abs(one / games - 1 / count) < 0.01, `${count}: ${turns}`)
  }
})

const fields = [
  ['360×640', 360, 394],
  ['360×640 помилка', 360, 366],
  ['360 найменше', 360, 300],
  ['390×844', 390, 602],
  ['568×320', 568, 208],
  ['667×375', 667, 263],
  ['667×375 помилка', 667, 223],
  ['768×1024', 768, 769],
  ['820×1180', 820, 925],
  ['1024×768', 1024, 520],
  ['1280×800', 1280, 545],
  ['1440×900', 1440, 645],
]

test('поле: нічого не накладається, місця не менше за обіцяне', () => {
  for (const [name, width, height] of fields)
    for (const count of [2, 3, 4])
      for (const turns of [false, true]) {
        const plan = planField(width, height, count, turns)
        const { sign, head, text, bar, holes } = plan
        const note = `${name}, ${count}, ${turns}`
        assert.equal(holes.length, count)
        assert.ok(
          (text.width >= 155 && text.height >= 47) ||
            (text.width >= 117 && text.height >= 67),
          `${note}: ${text.width}×${text.height}`,
        )
        assert.ok(head >= 36, `${note}: крота видно на ${head}`)
        assert.ok(moleScale(plan) * 72 <= head, note)
        assert.equal(bar, turns || !plan.low ? 48 : 0)
        const boxes = holes.map(({ x, bottom }) => ({
          left: x - sign.width / 2,
          right: x + sign.width / 2,
          top: bottom - sign.height - head,
          bottom,
        }))
        for (const [i, a] of boxes.entries()) {
          assert.ok(a.left >= 0 && a.right <= width, note)
          assert.ok(a.top >= 0 && a.bottom <= height - bar, note)
          assert.ok(a.bottom - a.top >= 44 && a.right - a.left >= 44, note)
          for (const b of boxes.slice(i + 1))
            assert.ok(
              a.right <= b.left || a.bottom <= b.top,
              `${note}: накладання`,
            )
        }
      }
})

test('фінал: кошик і кроти вміщаються на кожному екрані', () => {
  for (const [width, height] of [
    [320, 420],
    [360, 460],
    [390, 640],
    [568, 160],
    [667, 220],
    [768, 800],
    [1280, 590],
    [1440, 690],
  ]) {
    const { spots, ground, basket, scale } = planHarvest(width, height)
    const note = `${width}×${height}`
    assert.ok(basket.y + 36 * scale <= height, note)
    // Три ряди моркви над кошиком.
    assert.ok(basket.y - 142 * scale >= 0, note)
    assert.ok(ground - 72 * scale >= 0, note)
    for (const x of spots) {
      assert.ok(x - 50 * scale >= 0 && x + 50 * scale <= width, note)
      assert.ok(Math.abs(x - basket.x) >= (84 + 34) * scale, note)
    }
  }
})

test('правило «Таблички»: невідоме й відсутнє — завжди видно', () => {
  for (const value of [undefined, 'constructor', '__proto__', 'три', 2, true])
    assert.equal(readSigns({ signs: value }), 'all', String(value))
  for (const value of signs) assert.equal(readSigns({ signs: value }), value)
  const rules = {
    picks: [
      {
        key: 'signs',
        options: signs.map((value) => ({ value })),
        initial: 'all',
      },
    ],
  }
  assert.equal(knownSettings({ signs: 'constructor' }, rules).signs, 'all')
  assert.equal(knownSettings(undefined, rules).signs, 'all')
  assert.equal(knownSettings({ signs: 'one' }, rules).signs, 'one')
})
