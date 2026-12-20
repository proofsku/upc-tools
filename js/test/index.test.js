import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, checkDigit, describe, expandUpcE, toUpc, withCheckDigit } from '../index.js'

test('check digit of a UPC-A body', () => {
  assert.equal(checkDigit('03600029145'), 2)
  assert.equal(withCheckDigit('03600029145'), '036000291452')
})

test('valid codes of every length', () => {
  assert.deepEqual(analyze('036000291452'), { kind: 'valid', format: 'UPC-A', code: '036000291452' })
  assert.deepEqual(analyze('4006381333931'), { kind: 'valid', format: 'EAN-13', code: '4006381333931' })
  assert.deepEqual(analyze('96385074'), { kind: 'valid', format: 'EAN-8', code: '96385074' })
  assert.deepEqual(analyze('10036000291459'), { kind: 'valid', format: 'GTIN-14', code: '10036000291459' })
  assert.deepEqual(analyze('00036000291452'), { kind: 'valid', format: 'UPC-A in 14-digit form', code: '00036000291452' })
})

test('lost leading zeros are restored', () => {
  assert.deepEqual(analyze('36000291452'), { kind: 'restored', code: '036000291452' })
  assert.deepEqual(analyze(36000291452), { kind: 'restored', code: '036000291452' })
  assert.equal(describe(analyze('36000291452')), 'Leading zeros were lost. The full UPC is 036000291452')
})

test('scientific notation cannot be repaired unless every digit is shown', () => {
  assert.deepEqual(analyze('3.60003E+10'), { kind: 'scientific' })
  assert.deepEqual(analyze('3.6000291452E+10'), { kind: 'restored', code: '036000291452' })
  assert.equal(analyze('3,6000291452E+10').code, '036000291452')
})

test('wrong check digit does not suggest a code', () => {
  assert.deepEqual(analyze('036000291453'), { kind: 'bad-check', format: 'UPC-A' })
  assert.doesNotMatch(describe(analyze('036000291453')), /036000291452/)
  assert.match(describe(analyze('4006381333932')), /^Wrong check digit for an EAN-13/)
  assert.doesNotMatch(describe(analyze('03600029145')), /036000291452/)
})

test('placeholder codes are not real', () => {
  assert.deepEqual(analyze('000000000017'), { kind: 'placeholder' })
  assert.deepEqual(analyze('0000000017'), { kind: 'placeholder' })
})

test('restricted and coupon ranges are flagged', () => {
  assert.deepEqual(analyze('212345678909'), { kind: 'valid', format: 'UPC-A', code: '212345678909', range: 'restricted' })
  assert.equal(analyze('512345678900').range, 'coupon')
  assert.match(describe(analyze('212345678909')), /Google Merchant Center does not accept it/)
})

test('junk values', () => {
  assert.deepEqual(analyze(''), { kind: 'empty' })
  assert.deepEqual(analyze('000000000000'), { kind: 'repeated' })
  assert.deepEqual(analyze('ABC123'), { kind: 'not-digits' })
  assert.deepEqual(analyze('12345'), { kind: 'bad-length', length: 5 })
})

test('Excel text wrappers and spaces are ignored', () => {
  assert.deepEqual(analyze('="036000291452"'), { kind: 'valid', format: 'UPC-A', code: '036000291452' })
  assert.deepEqual(analyze("'036000291452"), { kind: 'valid', format: 'UPC-A', code: '036000291452' })
  assert.deepEqual(analyze('0 36000 29145 2'), { kind: 'valid', format: 'UPC-A', code: '036000291452' })
})

test('UPC-E expands to UPC-A', () => {
  assert.equal(expandUpcE('04252614'), '042100005264')
  assert.deepEqual(toUpc('04252614'), { upc: '042100005264', text: 'UPC-E, the short form of this UPC-A' })
})

test('GTIN and EAN to UPC', () => {
  assert.equal(toUpc('0036000291452').upc, '036000291452')
  assert.equal(toUpc('00036000291452').upc, '036000291452')
  assert.equal(toUpc('4006381333931').upc, null)
  assert.equal(toUpc('10036000291459').upc, null)
  assert.doesNotMatch(toUpc('10036000291459').text, /036000291452/)
  assert.deepEqual(toUpc('36000291452'), { upc: '036000291452', text: 'UPC-A that lost its leading zeros' })
})
