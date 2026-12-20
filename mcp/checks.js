import { analyze, describe, toUpc } from '@proofsku/upc-tools'

export const PLACEHOLDER_SIDES = new Set([1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 24])
export const MIN_SIDE = 0.05
export const MAX_SIDE = 600
export const MIN_WEIGHT = 0.005
export const MAX_WEIGHT = 5000
export const MIN_DENSITY = 0.0001
export const MAX_DENSITY = 0.41
export const CM_PER_INCH = 2.54
export const LB_PER_KG = 1 / 0.45359237

const EMPTY = new Set([
  'N/A', 'NA', 'N.A.', 'N.A', '#N/A', '-', '--', '---', '...', '?', 'TBD', 'TBA', 'NONE', 'NIL', 'NULL',
  'UNKNOWN', 'NOT AVAILABLE', 'NOT APPLICABLE', 'NO DATA', 'CALL', 'DOES NOT APPLY', 'CALL FOR PRICE',
  'CALL FOR PRICING', '#VALUE!', '#REF!', '#DIV/0!', '#NAME?', '#NUM!', '#NULL!', '#SPILL!', '#CALC!',
  '#FIELD!', '#BLOCKED!', '#GETTING_DATA',
])

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec'
const EXCEL_DAMAGED_MPN = new RegExp(
  `^(?:[0-9.]+[eE]\\+[0-9]+|[0-9]{1,2}-(?:${MONTHS})(?:-[0-9]{2,4})?|(?:${MONTHS})-[0-9]{1,4}|[0-9]{1,2}/[0-9]{1,2}/[0-9]{2,4})$`,
  'i',
)

const UPC_ISSUES = {
  scientific: 'UPC is in scientific notation, digits were lost',
  'not-digits': 'UPC contains characters other than digits',
  'bad-length': 'UPC length is not 8, 12, 13 or 14 digits',
  'bad-check': 'UPC check digit is wrong',
  repeated: 'UPC is not a real code: all digits are the same',
  placeholder: 'UPC is not a real code: almost all zeros, like a placeholder',
  restored: 'UPC lost its leading zeros, the check digit is valid after restoring them',
}

const RANGE_ISSUES = {
  restricted: 'UPC is in a restricted range that Google Merchant Center does not accept',
  coupon: 'UPC is in a coupon range that Google Merchant Center does not accept',
}

const PLACEHOLDER = 'Dimensions look like a placeholder cube'

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

const clean = (value) => {
  const text = value === undefined || value === null ? '' : String(value).trim()
  return EMPTY.has(text.toUpperCase()) ? '' : text
}

const partKey = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')

const toNumber = (value) => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  const text = clean(value)
    .replace(',', '.')
    .replace(/\s*(in|inch|inches|"|cm|lb|lbs|pounds?|kg)\.?$/i, '')
  if (text === '' || !/^[0-9]*\.?[0-9]+$/.test(text)) {
    return null
  }
  return Number(text)
}

export function checkCode(raw) {
  const verdict = analyze(raw)
  const conversion = toUpc(raw)
  return {
    input: String(raw),
    status: verdict.kind,
    message: describe(verdict),
    fixed: verdict.kind === 'restored' ? verdict.code : null,
    upcA: conversion.upc,
    upcANote: conversion.text + (conversion.note ?? ''),
  }
}

export function checkSize(sides, weight) {
  const warnings = []
  const dims = sides.every((side) => side !== null) && sides.length === 3 ? sides : null
  if (sides.length > 0 && !dims) {
    warnings.push('One or more dimensions are empty or not numbers')
  } else if (dims && dims.some((side) => side < MIN_SIDE || side > MAX_SIDE)) {
    warnings.push(`A side is outside ${MIN_SIDE} to ${MAX_SIDE} inches`)
  } else if (dims && dims[0] === dims[1] && dims[1] === dims[2] && PLACEHOLDER_SIDES.has(dims[0])) {
    warnings.push(PLACEHOLDER)
  }
  const weightOk = weight !== null && weight >= MIN_WEIGHT && weight <= MAX_WEIGHT
  if (weight !== null && !weightOk) {
    warnings.push(`Weight is outside ${MIN_WEIGHT} to ${MAX_WEIGHT.toLocaleString('en-US')} pounds`)
  }
  if (dims && weightOk && warnings.length === 0) {
    const density = weight / (dims[0] * dims[1] * dims[2])
    if (density > MAX_DENSITY) {
      warnings.push('Weight and dimensions give a physically impossible density: denser than solid lead')
    } else if (density < MIN_DENSITY) {
      warnings.push('Weight and dimensions give a physically impossible density: lighter than packing foam')
    }
  }
  return warnings
}

export function convertPackage(item, { lengthUnit = 'in', weightUnit = 'lb', divisor = 139 } = {}) {
  const sides = [item.length, item.width, item.height]
    .filter((side) => side !== undefined && side !== null && side !== '')
    .map(toNumber)
    .map((side) => (side === null ? null : lengthUnit === 'cm' ? side / CM_PER_INCH : side))
  const rawWeight = item.weight === undefined || item.weight === null || item.weight === '' ? null : toNumber(item.weight)
  const weight = rawWeight === null ? null : weightUnit === 'kg' ? rawWeight * LB_PER_KG : rawWeight
  const warnings = checkSize(sides, weight)
  if (item.weight !== undefined && item.weight !== null && item.weight !== '' && rawWeight === null) {
    warnings.push('Weight is not a number')
  }
  const complete = sides.length === 3 && sides.every((side) => side !== null)
  const dimensionalWeight = complete ? sides[0] * sides[1] * sides[2] / divisor : null
  return {
    lengthIn: complete ? round(sides[0]) : null,
    widthIn: complete ? round(sides[1]) : null,
    heightIn: complete ? round(sides[2]) : null,
    weightLb: weight === null ? null : round(weight, 3),
    dimensionalWeightLb: dimensionalWeight === null ? null : round(dimensionalWeight),
    billableWeightLb:
      dimensionalWeight === null || weight === null ? null : round(Math.max(dimensionalWeight, weight)),
    warnings,
  }
}

export function checkRows(rows) {
  const results = rows.map((row) => {
    const issues = []
    const brand = partKey(clean(row.brand))
    const mpnRaw = clean(row.mpn)
    const mpn = partKey(mpnRaw)
    if ('brand' in row && !brand) {
      issues.push('Brand is empty')
    }
    if ('mpn' in row) {
      if (!mpnRaw) {
        issues.push('MPN is empty')
      } else if (mpn.length < 3 || /^0+$/.test(mpn)) {
        issues.push('MPN is too short or contains only zeros')
      }
      if (mpnRaw && EXCEL_DAMAGED_MPN.test(mpnRaw)) {
        issues.push('MPN looks changed by Excel into a date or scientific notation')
      }
    }
    let code = null
    let fixedUpc = null
    if ('upc' in row) {
      const raw = clean(row.upc)
      if (!raw) {
        issues.push('UPC is empty')
      } else {
        const verdict = analyze(raw)
        if (UPC_ISSUES[verdict.kind]) {
          issues.push(UPC_ISSUES[verdict.kind])
        }
        if (verdict.kind === 'restored') {
          fixedUpc = verdict.code
        }
        if (verdict.range) {
          issues.push(RANGE_ISSUES[verdict.range])
        }
        if (verdict.kind === 'valid' || verdict.kind === 'restored') {
          code = verdict.code.padStart(14, '0')
        }
      }
    }
    const sideFields = ['length', 'width', 'height'].filter((field) => field in row)
    const sides = []
    if (sideFields.length > 0) {
      if (sideFields.some((field) => clean(row[field]) === '')) {
        issues.push('One or more dimensions are empty')
      } else {
        sides.push(...sideFields.map((field) => toNumber(row[field])))
      }
    }
    let weight = null
    if ('weight' in row) {
      if (clean(row.weight) === '') {
        issues.push('Weight is empty')
      } else {
        weight = toNumber(row.weight)
        if (weight === null) {
          issues.push('Weight is not a number')
        }
      }
    }
    issues.push(...checkSize(sides, weight))
    return { issues, fixedUpc, product: mpn.length >= 3 && !/^0+$/.test(mpn) ? `${brand}|${mpn}` : null, code }
  })
  const products = new Map()
  const owners = new Map()
  for (const result of results) {
    if (result.product) {
      products.set(result.product, (products.get(result.product) ?? 0) + 1)
    }
    if (result.code) {
      const set = owners.get(result.code) ?? new Set()
      set.add(result.product)
      owners.set(result.code, set)
    }
  }
  const counts = {}
  const out = results.map((result, index) => {
    if (result.product && products.get(result.product) > 1) {
      result.issues.push('Same brand and MPN appear on several rows')
    }
    if (result.code && owners.get(result.code).size > 1) {
      result.issues.push('Same UPC appears on different products in this file')
    }
    for (const issue of result.issues) {
      counts[issue] = (counts[issue] ?? 0) + 1
    }
    return { row: index + 1, issues: result.issues, fixedUpc: result.fixedUpc }
  })
  return {
    rows: rows.length,
    rowsWithIssues: out.filter((row) => row.issues.length > 0).length,
    issueCounts: counts,
    results: out,
  }
}
