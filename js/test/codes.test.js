import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyze, describe, toUpc } from '../index.js'

const codes = JSON.parse(readFileSync(new URL('../../testdata/codes.json', import.meta.url), 'utf8'))

test('shared example codes', () => {
  assert.ok(codes.length > 0)
  for (const { input, verdict, description, conversion } of codes) {
    const label = JSON.stringify(input)
    assert.deepEqual(analyze(input), verdict, label)
    assert.equal(describe(analyze(input)), description, label)
    assert.deepEqual(toUpc(input), conversion, label)
  }
})
