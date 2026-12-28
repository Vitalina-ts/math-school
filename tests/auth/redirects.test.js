import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { URL } from 'node:url'
import {
  afterSignIn,
  guardCabinet,
  loginPath,
} from '../../src/features/auth/redirects.ts'

const roles = ['admin', 'teacher', 'student']
const signedIn = (role) => ({ status: 'signedIn', role })

describe('Захист кабінетів', () => {
  for (const role of roles) {
    for (const cabinet of roles) {
      const path = `/${cabinet}/calendar?week=2`
      test(`${role} → /${cabinet}`, () => {
        assert.deepEqual(
          guardCabinet(signedIn(role), cabinet, path),
          role === cabinet ? 'open' : { redirect: `/${role}` },
        )
      })
    }
    test(`без входу → /${role}: спершу вхід, потім та сама сторінка`, () => {
      const path = `/${role}/calendar?week=2#day`
      for (const status of ['signedOut', 'blocked', 'failed']) {
        const { redirect } = guardCabinet({ status }, role, path)
        assert.equal(redirect, loginPath(path))
        const next = new URL(redirect, 'https://x.test').searchParams.get(
          'next',
        )
        assert.equal(afterSignIn(role, next), path)
      }
    })
    test(`поки йде перевірка, /${role} не показуємо`, () => {
      assert.equal(
        guardCabinet({ status: 'loading' }, role, `/${role}`),
        'loading',
      )
    })
  }
})

describe('Повернення після входу', () => {
  for (const role of roles) {
    test(`${role}: без адреси — у свій кабінет`, () => {
      assert.equal(afterSignIn(role, null), `/${role}`)
      assert.equal(afterSignIn(role, ''), `/${role}`)
    })
  }
  test('чужий кабінет замінюємо своїм', () => {
    assert.equal(afterSignIn('student', '/teacher/calendar'), '/student')
    assert.equal(afterSignIn('student', '/students'), '/student')
    assert.equal(afterSignIn('student', '/student/../admin'), '/student')
  })
  test('на інші сайти не повертаємо', () => {
    for (const next of [
      'https://evil.test/student',
      '//evil.test/student',
      '/\\evil.test/student',
      '\\\\evil.test/student',
      'https:evil.test/student',
      '/student/..//evil.test',
      '/\t/evil.test/student',
      ' //evil.test/student',
      'javascript:alert(1)',
      'http://[',
    ]) {
      assert.equal(afterSignIn('student', next), '/student', next)
    }
  })
})
