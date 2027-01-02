import assert from 'node:assert/strict'
import test from 'node:test'
import {
  guardMs,
  inset,
  motionMs,
  planRace,
  planScene,
  shownLead,
} from '../../src/templates/race/layout.ts'
import {
  drive,
  longestStreak,
  nitroPossible,
  placeOf,
  raceAt,
  readRules,
  rivalAt,
  trackShare,
} from '../../src/templates/race/race.ts'

const levels = { easy: [50, 30], even: [70, 50], strong: [90, 70] }
/** '+' правильна, '-' помилка, великі 'P' і 'M' — те саме з нітро. */
const past = (text) =>
  [...text].map((one) => ({
    correct: '+P'.includes(one),
    ...('PM'.includes(one) && { mark: 'nitro' }),
  }))
const go = (text, nitro = true) => drive(past(text), nitro)

/** Незалежний запис правил із плану: у відрізках, а не чвертях. */
function model(text) {
  let way = 0
  let row = 0
  let charge = 0
  for (const one of text) {
    const right = '+P'.includes(one)
    const fire = 'PM'.includes(one) && charge === 1
    way += right ? (fire ? 1.25 : 1) : 0.5
    if (fire) charge = 0
    row = !right ? 0 : charge ? row : row + 1
    if (row === 3) {
      row = 0
      charge = 1
    }
  }
  return { way, row, charge }
}

test('усі послідовності до 8 завдань з усіма вмиканнями нітро', () => {
  let games = 0
  const walk = (text) => {
    if (text) {
      games++
      const own = go(text)
      const { way, row, charge } = model(text)
      if (
        own.distance !== way * 4 ||
        own.streak !== row ||
        own.charged !== (charge === 1)
      )
        assert.fail(`${text}: ${JSON.stringify(own)}, за правилами ${way}`)
    }
    if (text.length < 8) for (const one of '+-PM') walk(text + one)
  }
  walk('')
  assert.equal(games, 87_380)
})

test('нітро: крайні випадки з плану', () => {
  assert.equal(go('P').distance, 4, 'без заряду')
  assert.equal(go('+++P').distance, 17, 'одне нітро')
  assert.equal(go('+++PP').distance, 21, 'один заряд діє раз')
  assert.deepEqual(
    go('++++++'),
    { distance: 24, streak: 0, charged: true, boosted: false },
    'другого заряду в запасі немає',
  )
  assert.equal(go('+++P').streak, 1, 'відповідь з нітро починає нову серію')
  assert.equal(go('+++-').charged, true, 'помилка без нітро лишає заряд')
  assert.equal(go('+++M').charged, false, 'помилка з нітро витрачає заряд')
  assert.equal(go('+++M').distance, go('+++-').distance)
  assert.equal(go('++-+').streak, 1, 'помилка обнуляє серію')
  assert.equal(go('+++P', false).distance, 16, 'нітро вимкнено')
  assert.equal(go('+++', false).charged, false)
})

test('без нітро важить лише кількість правильних, а не порядок', () => {
  for (let total = 1; total <= 10; total++)
    for (let bits = 0; bits < 2 ** total; bits++) {
      const text = Array.from({ length: total }, (_, i) =>
        (bits >> i) & 1 ? '+' : '-',
      ).join('')
      const right = text.replaceAll('-', '').length
      assert.equal(go(text, false).distance, 2 * total + 2 * right)
      assert.equal(go(text).distance, 2 * total + 2 * right)
    }
})

test('усі правильні — перше місце на кожному рівні, навіть без нітро', () => {
  for (let total = 1; total <= 50; total++)
    for (const rivals of Object.keys(levels)) {
      const history = past('+'.repeat(total))
      for (const nitro of ['student', 'off'])
        assert.equal(
          raceAt(history, total, readRules({ rivals, nitro })).place,
          1,
        )
    }
})

/** Найбільша відстань за стількох помилок: перебір станів, а не порядків. */
function best(total, wrong) {
  let states = new Map([['0,0,0', 0]])
  for (let i = 0; i < total; i++) {
    const after = new Map()
    const put = (key, way) => after.set(key, Math.max(after.get(key) ?? 0, way))
    for (const [key, way] of states) {
      const [row, charge, missed] = key.split(',').map(Number)
      for (const fire of charge ? [0, 1] : [0]) {
        const left = charge - fire
        const next = left ? 0 : row + 1
        put(
          next === 3 ? `0,1,${missed}` : `${next},${left},${missed}`,
          way + 4 + fire,
        )
        put(`0,${left},${missed + 1}`, way + 2)
      }
    }
    states = after
  }
  return Math.max(
    ...[...states]
      .filter(([key]) => +key.split(',')[2] === wrong)
      .map(([, way]) => way),
  )
}

test('скільки правильних треба для першого місця: таблиця плану', () => {
  const need = (total, level, distance) => {
    const rivals = levels[level].map((one) => rivalAt(total, total, one))
    for (let right = 0; right <= total; right++)
      if (placeOf(distance(right), rivals) === 1) return right
  }
  for (const [total, ...row] of [
    [1, [1, 1], [1, 1], [1, 1]],
    [5, [3, 3], [4, 4], [5, 5]],
    [10, [5, 5], [7, 7], [9, 8]],
    [12, [6, 6], [8, 7], [11, 10]],
    [20, [10, 9], [14, 13], [18, 16]],
    [50, [25, 22], [35, 31], [45, 39]],
  ])
    Object.keys(levels).forEach((level, i) => {
      const plain = need(total, level, (right) => 2 * total + 2 * right)
      const nitro = need(total, level, (right) => best(total, total - right))
      assert.deepEqual([plain, nitro], row[i], `${total} завдань, ${level}`)
    })
})

test('суперник: не залежить від учня, частка точна, їде рівномірно', () => {
  for (let total = 1; total <= 50; total++)
    for (const percent of [30, 50, 70, 90]) {
      // Округлення цілими: 45 завдань × 70 % — це 32, а не 31.
      const right = Math.floor((total * percent + 50) / 100)
      assert.equal(rivalAt(total, total, percent), 2 * total + 2 * right)
      let before = 0
      for (let done = 1; done <= total; done++) {
        const way = rivalAt(done, total, percent)
        assert.ok([2, 4].includes(way - before))
        // Від рівномірного розкладу не відходить більш як на одну відповідь.
        assert.ok(Math.abs((way - 2 * done) / 2 - (right * done) / total) < 1)
        before = way
      }
    }
  const rules = readRules({ rivals: 'strong' })
  for (const text of ['++++-', '-----', '+++P+'])
    assert.deepEqual(
      raceAt(past(text), 10, rules).rivals,
      raceAt(past('+++++'), 10, rules).rivals,
    )
})

test('за нічиєї попереду учень; обидва попереду — третє місце', () => {
  assert.equal(placeOf(10, [10, 8]), 1)
  assert.equal(placeOf(9, [10, 9]), 2)
  assert.equal(placeOf(7, [10, 10]), 3)
  assert.equal(placeOf(0, []), 1)
})

test('правила: відсутнє й невідоме — як спочатку', () => {
  const initial = { rivals: [70, 50], nitro: true, place: false }
  assert.deepEqual(readRules({}), initial)
  assert.deepEqual(
    readRules({ rivals: 'надсильні', nitro: 'auto', place: 'так' }),
    initial,
  )
  assert.deepEqual(readRules({ rivals: 'none', nitro: 'off', place: true }), {
    rivals: [],
    nitro: false,
    place: true,
  })
  // Ключі прототипу — теж лише невідомі значення.
  for (const odd of [
    'constructor',
    '__proto__',
    'toString',
    'hasOwnProperty',
    '',
    'EVEN',
    ['easy'],
    { toString: () => 'easy' },
    null,
    0,
    true,
  ])
    assert.deepEqual(
      readRules({ rivals: odd, nitro: odd, place: odd === true ? 1 : odd }),
      initial,
      String(JSON.stringify(odd)),
    )
  assert.equal(nitroPossible(readRules({}), 3), false)
  assert.equal(nitroPossible(readRules({}), 4), true)
  assert.equal(nitroPossible(readRules({ nitro: 'off' }), 50), false)
})

test('найдовша серія й частка траси', () => {
  assert.equal(longestStreak(past('++-+++-+')), 3)
  assert.equal(longestStreak(past('---')), 0)
  assert.equal(trackShare(20, 10), 0.5)
  assert.equal(trackShare(42, 10), 1, 'нітро не веде за прапор')
})

test('на екрані видно справжній порядок, але ніхто не зникає', () => {
  let before = -1
  for (let lead = -100; lead <= 100; lead++) {
    const shown = shownLead(lead)
    assert.ok(Math.abs(shown) <= 0.42)
    if (Math.abs(lead) < 60) assert.ok(shown > before, String(lead))
    before = shown
  }
  assert.equal(shownLead(0), 0)
})

test('темп міняє лише тривалість руху', () => {
  assert.deepEqual(
    ['calm', 'normal', 'fast'].map((speed) => motionMs(speed, true)),
    [1800, 1400, 1000],
  )
  assert.equal(motionMs('fast', false), motionMs('calm', false))
  assert.equal(guardMs, 400)
})

/** Розміри поля гри: 360×640 … 1440×900 і телефон боком. */
const fields = [
  [360, 320],
  [360, 340],
  [390, 544],
  [568, 208],
  [667, 250],
  [844, 290],
  [768, 720],
  [820, 870],
  [1280, 500],
  [1440, 620],
  [1920, 800],
]
test('місце є на кожному екрані й не під кнопками', () => {
  for (const [width, height] of [
    ...fields,
    [320, 320],
    [340, 340],
    [480, 208],
    [959, 600],
    [960, 400],
    [1024, 520],
    [1099, 620],
    [1100, 620],
  ]) {
    const name = `${width}×${height}`
    const { status, nitro, buttons } = planRace(width, height, 4)
    assert.ok(status.width >= 56 && status.height >= 28, name)
    assert.ok(status.x >= 0 && status.x + status.width <= width, name)
    assert.ok(status.y + status.height <= height, name)
    for (const other of [nitro, ...buttons])
      assert.ok(
        status.x + status.width <= other.x ||
          other.x + other.width <= status.x ||
          status.y + status.height <= other.y ||
          other.y + other.height <= status.y,
        `${name}: накладання`,
      )
  }
})

test('кнопки: не менші за 44, не накладаються, вміщують обіцяне', () => {
  for (const [width, height] of fields)
    for (const count of [2, 3, 4]) {
      const name = `${width}×${height}, ${count}`
      const { scene, nitro, buttons } = planRace(width, height, count)
      assert.equal(buttons.length, count)
      const all = [...buttons, nitro]
      for (const [i, one] of all.entries()) {
        assert.ok(one.width >= 44 && one.height >= 44, name)
        assert.ok(one.x >= 0 && one.y >= 0, name)
        assert.ok(one.x + one.width <= width, name)
        assert.ok(one.y + one.height <= height, name)
        for (const other of [...all.slice(i + 1), scene])
          assert.ok(
            one.x + one.width <= other.x ||
              other.x + other.width <= one.x ||
              one.y + one.height <= other.y ||
              other.y + other.height <= one.y,
            `${name}: накладання`,
          )
      }
      for (const button of buttons) {
        const place = [button.width - inset.x, button.height - inset.y]
        assert.ok(
          (place[0] >= 151 && place[1] >= 47) ||
            (place[0] >= 118 && place[1] >= 79),
          `${name}: ${place}`,
        )
      }
      const { road, lane, scale } = planScene(scene)
      assert.ok(road >= 20 && lane >= 20 && scale > 0.25, `${name}: траса`)
    }
})
