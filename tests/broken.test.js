import assert from 'node:assert'
import test from 'node:test'

test('навмисно зламаний: перевіряємо, що GitHub зупиняє злиття', () =>
  assert.equal(1, 2))
