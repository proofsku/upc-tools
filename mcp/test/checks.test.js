import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCode, checkRows, convertPackage } from '../checks.js'

test('restores lost leading zeros only when the check digit confirms them', () => {
  assert.equal(checkCode('36000291452').fixed, '036000291452')
  assert.equal(checkCode('36000291453').fixed, null)
})

test('reports scientific notation and gives the UPC-A form of a GTIN-14', () => {
  assert.equal(checkCode('3.60003E+10').status, 'scientific')
  assert.equal(checkCode('00036000291452').upcA, '036000291452')
})

test('converts centimeters and kilograms and calculates dimensional weight', () => {
  const result = convertPackage({ length: 25.4, width: 20.32, height: 15.24, weight: 2 }, { lengthUnit: 'cm', weightUnit: 'kg' })
  assert.deepEqual([result.lengthIn, result.widthIn, result.heightIn], [10, 8, 6])
  assert.equal(result.weightLb, 4.409)
  assert.equal(result.dimensionalWeightLb, 3.45)
  assert.equal(result.billableWeightLb, 4.41)
  assert.deepEqual(result.warnings, [])
})

test('warns about placeholder cubes, impossible density and out of range values', () => {
  assert.deepEqual(convertPackage({ length: 10, width: 10, height: 10, weight: 5 }).warnings, ['Dimensions look like a placeholder cube'])
  assert.match(convertPackage({ length: 2, width: 2, height: 40, weight: 900 }).warnings[0], /solid lead/)
  assert.match(convertPackage({ length: 700, width: 8, height: 6, weight: 2 }).warnings[0], /outside 0.05 to 600/)
  assert.match(convertPackage({ length: 10, width: 8, height: 6, weight: 6000 }).warnings[0], /outside 0.005 to 5,000/)
})

test('checks rows like the file check', () => {
  const report = checkRows([
    { brand: 'Northline Auto', mpn: 'NL-1001', upc: '036000291452', length: 10, width: 8, height: 6, weight: 5 },
    { brand: 'Northline Auto', mpn: 'NL-1002', upc: '12345678905', length: 10, width: 8, height: 6, weight: 5 },
    { brand: 'Redpoint Parts', mpn: 'RP-2002', upc: '036000291452', length: 10, width: 8, height: 6, weight: 5 },
    { brand: 'N/A', mpn: '12-Mar', upc: '3.6E+10', length: 12, width: 12, height: 12, weight: '' },
    { brand: 'Summit', mpn: 'SG-304', upc: '000000000000' },
    { brand: 'Summit', mpn: 'SG-304', upc: '090000000000' },
  ])
  assert.equal(report.rows, 6)
  assert.deepEqual(report.results[0].issues, ['Same UPC appears on different products in this file'])
  assert.equal(report.results[1].fixedUpc, '012345678905')
  assert.deepEqual(report.results[3].issues, [
    'Brand is empty',
    'MPN looks changed by Excel into a date or scientific notation',
    'UPC is in scientific notation, digits were lost',
    'Weight is empty',
    'Dimensions look like a placeholder cube',
  ])
  assert.ok(report.results[4].issues.includes('UPC is not a real code: all digits are the same'))
  assert.ok(report.results[5].issues.includes('UPC check digit is wrong'))
  assert.ok(report.results[5].issues.includes('Same brand and MPN appear on several rows'))
})

test('never suggests a code and flags placeholders and restricted or coupon ranges', () => {
  assert.doesNotMatch(checkCode('036000291453').message, /036000291452/)
  assert.doesNotMatch(checkCode('10036000291459').upcANote, /036000291452/)
  assert.equal(checkCode('000000000017').status, 'placeholder')
  assert.match(checkCode('212345678909').upcANote, /restricted range/)
  assert.ok(checkRows([{ upc: '512345678900' }]).results[0].issues.includes('UPC is in a coupon range that Google Merchant Center does not accept'))
})

test('reads a UPC in scientific notation only when every digit is shown', () => {
  assert.equal(checkCode('3.6000291452E+10').fixed, '036000291452')
  assert.equal(checkCode('3.60003E+10').status, 'scientific')
})
