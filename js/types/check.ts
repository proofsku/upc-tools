import { analyze, checkDigit, describe, toUpc } from '../index.js'
import type { Conversion, Range, Verdict } from '../index.js'

const verdict: Verdict = analyze(36000291452)
const text: string = describe(verdict)
const digit: number = checkDigit('03600029145')
const conversion: Conversion = toUpc('36000291452')
const upc: string | null = conversion.upc

if (verdict.kind === 'valid' || verdict.kind === 'restored') {
  const code: string = verdict.code
  const range: Range | undefined = verdict.range
  console.log(code, range)
}

console.log(text, digit, upc)
