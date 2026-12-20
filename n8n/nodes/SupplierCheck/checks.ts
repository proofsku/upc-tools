export type Verdict =
	| { kind: 'empty' }
	| { kind: 'scientific' }
	| { kind: 'not-digits' }
	| { kind: 'repeated' }
	| { kind: 'placeholder' }
	| { kind: 'bad-length'; length: number }
	| { kind: 'bad-check'; format: string }
	| { kind: 'restored'; code: string; range?: Range }
	| { kind: 'valid'; format: string; code: string; range?: Range };

export type Range = 'restricted' | 'coupon';

export type Value = string | number | null | undefined;

const SCIENTIFIC = /^[0-9]*[.,]?[0-9]+[eE][+-]?[0-9]+$/;
const SEPARATORS = /[ \u00a0-]/g;
const EXACT_SCIENTIFIC = /^([1-9])[.,]([0-9]+)[eE]\+?([0-9]+)$/;
const TEXT_WRAPPER = /^=?["']+|["']+$/g;

export const PLACEHOLDER_SIDES = new Set([1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 24]);
export const MIN_SIDE = 0.05;
export const MAX_SIDE = 600;
export const MIN_WEIGHT = 0.005;
export const MAX_WEIGHT = 5000;
export const MIN_DENSITY = 0.0001;
export const MAX_DENSITY = 0.41;
export const CM_PER_INCH = 2.54;
export const LB_PER_KG = 1 / 0.45359237;

const EMPTY = new Set([
	'N/A', 'NA', 'N.A.', 'N.A', '#N/A', '-', '--', '---', '...', '?', 'TBD', 'TBA', 'NONE', 'NIL', 'NULL',
	'UNKNOWN', 'NOT AVAILABLE', 'NOT APPLICABLE', 'NO DATA', 'CALL', 'DOES NOT APPLY', 'CALL FOR PRICE',
	'CALL FOR PRICING', '#VALUE!', '#REF!', '#DIV/0!', '#NAME?', '#NUM!', '#NULL!', '#SPILL!', '#CALC!',
	'#FIELD!', '#BLOCKED!', '#GETTING_DATA',
]);

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const EXCEL_DAMAGED_MPN = new RegExp(
	`^(?:[0-9.]+[eE]\\+[0-9]+|[0-9]{1,2}-(?:${MONTHS})(?:-[0-9]{2,4})?|(?:${MONTHS})-[0-9]{1,4}|[0-9]{1,2}/[0-9]{1,2}/[0-9]{2,4})$`,
	'i',
);

const UPC_ISSUES: Record<string, string> = {
	scientific: 'UPC is in scientific notation, digits were lost',
	'not-digits': 'UPC contains characters other than digits',
	'bad-length': 'UPC length is not 8, 12, 13 or 14 digits',
	'bad-check': 'UPC check digit is wrong',
	repeated: 'UPC is not a real code: all digits are the same',
	placeholder: 'UPC is not a real code: almost all zeros, like a placeholder',
	restored: 'UPC lost its leading zeros, the check digit is valid after restoring them',
};

const RANGE_ISSUES: Record<Range, string> = {
	restricted: 'UPC is in a restricted range that Google Merchant Center does not accept',
	coupon: 'UPC is in a coupon range that Google Merchant Center does not accept',
};

const PLACEHOLDER = 'Dimensions look like a placeholder cube';

export function checkDigit(body: string): number {
	let sum = 0;
	for (let i = 0; i < body.length; i++) {
		sum += Number(body[i]) * ((body.length - i) % 2 === 1 ? 3 : 1);
	}
	return (10 - (sum % 10)) % 10;
}

export function withCheckDigit(body: string): string {
	return body + checkDigit(body);
}

const hasValidCheckDigit = (digits: string) => checkDigit(digits.slice(0, -1)) === Number(digits[digits.length - 1]);

const isRepeated = (digits: string) => new Set(digits).size === 1;

export function expandUpcE(code: string): string {
	const body = code.slice(1, 7);
	const last = body[5];
	let expanded: string;
	if (last === '0' || last === '1' || last === '2') {
		expanded = body.slice(0, 2) + last + '0000' + body.slice(2, 5);
	} else if (last === '3') {
		expanded = body.slice(0, 3) + '00000' + body.slice(3, 5);
	} else if (last === '4') {
		expanded = body.slice(0, 4) + '00000' + body[4];
	} else {
		expanded = body.slice(0, 5) + '0000' + last;
	}
	return code[0] + expanded + code[7];
}

const isPlaceholder = (digits: string) => digits.length !== 8 && digits.replace(/^0+/, '').length <= 7;

function rangeOf(digits: string): Range | undefined {
	const gtin13 = digits.length === 12 ? '0' + digits : digits.length === 14 && digits[0] === '0' ? digits.slice(1) : digits;
	if (gtin13.length !== 13) {
		return undefined;
	}
	if (gtin13.startsWith('02') || gtin13.startsWith('04') || gtin13[0] === '2') {
		return 'restricted';
	}
	if (gtin13.startsWith('05') || gtin13.startsWith('98') || gtin13.startsWith('99')) {
		return 'coupon';
	}
	return undefined;
}

const withRange = (digits: string) => {
	const range = rangeOf(digits);
	return range ? { range } : {};
};

const EAN_8_OR_UPC_E = 'EAN-8 or UPC-E';

function formatName(digits: string) {
	if (digits.length === 14 && digits.startsWith('00')) {
		return 'UPC-A in 14-digit form';
	}
	if (digits.length === 14 && digits[0] === '0') {
		return 'EAN-13 in 14-digit form';
	}
	return (
		({ 8: 'EAN-8', 12: 'UPC-A', 13: 'EAN-13', 14: 'GTIN-14' } as Record<number, string>)[digits.length] ??
		`${digits.length}-digit code`
	);
}

const withArticle = (format: string) => (format.startsWith('EAN') ? 'an ' : 'a ') + format;

export function analyze(raw: Value): Verdict {
	const value = String(raw ?? '').trim().replace(TEXT_WRAPPER, '');
	if (value === '') {
		return { kind: 'empty' };
	}
	const exact = EXACT_SCIENTIFIC.exec(value);
	const allDigitsShown = exact !== null && exact[2].length === Number(exact[3]);
	if (SCIENTIFIC.test(value) && !allDigitsShown) {
		return { kind: 'scientific' };
	}
	const digits = allDigitsShown ? exact[1] + exact[2] : value.replace(/\.0+$/, '').replace(SEPARATORS, '');
	if (!/^[0-9]+$/.test(digits)) {
		return { kind: 'not-digits' };
	}
	if (digits.length === 10 || digits.length === 11) {
		const restored = digits.padStart(12, '0');
		if (isRepeated(restored) || isPlaceholder(restored)) {
			return { kind: 'placeholder' };
		}
		if (hasValidCheckDigit(restored)) {
			return { kind: 'restored', code: restored, ...withRange(restored) };
		}
		return { kind: 'bad-length', length: digits.length };
	}
	if (![8, 12, 13, 14].includes(digits.length)) {
		return { kind: 'bad-length', length: digits.length };
	}
	if (isRepeated(digits)) {
		return { kind: 'repeated' };
	}
	if (isPlaceholder(digits)) {
		return { kind: 'placeholder' };
	}
	const upcE = digits.length === 8 && (digits[0] === '0' || digits[0] === '1') && hasValidCheckDigit(expandUpcE(digits));
	if (hasValidCheckDigit(digits)) {
		return { kind: 'valid', format: upcE ? EAN_8_OR_UPC_E : formatName(digits), code: digits, ...withRange(digits) };
	}
	if (upcE) {
		return { kind: 'valid', format: 'UPC-E', code: digits };
	}
	return { kind: 'bad-check', format: formatName(digits) };
}

export function rangeNote(range?: Range): string {
	if (range === 'restricted') {
		return ', but in a restricted range (prefix 02, 04 or 2) meant for use inside a store or company. Google Merchant Center does not accept it';
	}
	if (range === 'coupon') {
		return ', but in a coupon range (prefix 05, 98 or 99). Google Merchant Center does not accept it';
	}
	return '';
}

export function describe(verdict: Verdict): string {
	switch (verdict.kind) {
		case 'empty':
			return 'Empty';
		case 'scientific':
			return 'Scientific notation: Excel has already lost digits, take the code from the original source';
		case 'not-digits':
			return 'Contains characters other than digits';
		case 'repeated':
			return 'Not a real code: all digits are the same';
		case 'placeholder':
			return 'Not a real code: almost all zeros, like a placeholder';
		case 'bad-length':
			return verdict.length === 10 || verdict.length === 11
				? `${verdict.length} digits: not a UPC with lost zeros, because the check digit does not match. A digit is missing or wrong, take the code from the original source`
				: `${verdict.length} digits: a UPC has 12, an EAN 13, a GTIN-14 14 and an EAN-8 or UPC-E 8`;
		case 'bad-check':
			return `Wrong check digit for ${withArticle(verdict.format)}. The mistake can be in any digit, so take the code from the original source instead of changing the last digit`;
		case 'restored':
			return `Leading zeros were lost. The full UPC is ${verdict.code}${rangeNote(verdict.range)}`;
		case 'valid':
			return verdict.format === EAN_8_OR_UPC_E
				? `Valid both as an EAN-8 and as a UPC-E. As a UPC-E, its full UPC-A is ${expandUpcE(verdict.code)}`
				: `Valid ${verdict.format}${rangeNote(verdict.range)}`;
	}
}

const withNote = (range?: Range) => (range ? { note: rangeNote(range) } : {});

export function toUpc(raw: Value): { upc: string | null; text: string; note?: string } {
	const verdict = analyze(raw);
	if (verdict.kind === 'restored') {
		return { upc: verdict.code, text: 'UPC-A that lost its leading zeros', ...withNote(verdict.range) };
	}
	if (verdict.kind !== 'valid') {
		return { upc: null, text: describe(verdict) };
	}
	const code = verdict.code;
	if (verdict.format === 'UPC-E') {
		return { upc: expandUpcE(code), text: 'UPC-E, the short form of this UPC-A' };
	}
	if (verdict.format === EAN_8_OR_UPC_E) {
		return {
			upc: expandUpcE(code),
			text: 'Valid both as an EAN-8 and as a UPC-E. An EAN-8 has no UPC-A form. If the package has a UPC-E barcode, its UPC-A is',
		};
	}
	if (code.length === 8) {
		return { upc: null, text: 'EAN-8: a short code that has no UPC-A form' };
	}
	if (code.length === 12) {
		return { upc: code, text: 'Already a UPC-A', ...withNote(verdict.range) };
	}
	if (code.length === 13) {
		return code[0] === '0'
			? { upc: code.slice(1), text: 'EAN-13 that starts with 0: the same code as this UPC-A', ...withNote(verdict.range) }
			: { upc: null, text: 'EAN-13 that does not start with 0: it has no UPC-A form' };
	}
	if (code.startsWith('00')) {
		return { upc: code.slice(2), text: '14-digit form of a UPC-A with zeros in front: the same code as this UPC-A', ...withNote(verdict.range) };
	}
	if (code[0] === '0') {
		return { upc: null, text: '14-digit form of an EAN-13 that does not start with 0: it has no UPC-A form' };
	}
	if (code[0] === '9') {
		return { upc: null, text: 'GTIN-14 that starts with 9 marks a variable measure item: it has no UPC-A form' };
	}
	if (code[1] === '0') {
		return { upc: null, text: 'GTIN-14 of a case or pack, not of a single item. Ask the supplier for the item UPC' };
	}
	return { upc: null, text: 'GTIN-14 of a case or pack whose item code is not a UPC-A' };
}

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

export const clean = (value: Value): string => {
	const text = value === undefined || value === null ? '' : String(value).trim();
	return EMPTY.has(text.toUpperCase()) ? '' : text;
};

const partKey = (text: string) =>
	text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '');

export const toNumber = (value: Value): number | null => {
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : null;
	}
	const text = clean(value)
		.replace(',', '.')
		.replace(/\s*(in|inch|inches|"|cm|lb|lbs|pounds?|kg)\.?$/i, '');
	if (text === '' || !/^[0-9]*\.?[0-9]+$/.test(text)) {
		return null;
	}
	return Number(text);
};

export function checkCode(raw: Value) {
	const verdict = analyze(raw);
	const conversion = toUpc(raw);
	return {
		status: verdict.kind,
		message: describe(verdict),
		fixed: verdict.kind === 'restored' ? verdict.code : null,
		upcA: conversion.upc,
		upcANote: conversion.text + (conversion.note ?? ''),
	};
}

export function checkSize(sides: Array<number | null>, weight: number | null): string[] {
	const warnings: string[] = [];
	const dims = sides.length === 3 && sides.every((side) => side !== null) ? (sides as number[]) : null;
	if (sides.length > 0 && !dims) {
		warnings.push('One or more dimensions are empty or not numbers');
	} else if (dims && dims.some((side) => side < MIN_SIDE || side > MAX_SIDE)) {
		warnings.push(`A side is outside ${MIN_SIDE} to ${MAX_SIDE} inches`);
	} else if (dims && dims[0] === dims[1] && dims[1] === dims[2] && PLACEHOLDER_SIDES.has(dims[0])) {
		warnings.push(PLACEHOLDER);
	}
	const weightOk = weight !== null && weight >= MIN_WEIGHT && weight <= MAX_WEIGHT;
	if (weight !== null && !weightOk) {
		warnings.push(`Weight is outside ${MIN_WEIGHT} to 5,000 pounds`);
	}
	if (dims && weight !== null && weightOk && warnings.length === 0) {
		const density = weight / (dims[0] * dims[1] * dims[2]);
		if (density > MAX_DENSITY) {
			warnings.push('Weight and dimensions give a physically impossible density: denser than solid lead');
		} else if (density < MIN_DENSITY) {
			warnings.push('Weight and dimensions give a physically impossible density: lighter than packing foam');
		}
	}
	return warnings;
}

export interface PackageInput {
	length?: Value;
	width?: Value;
	height?: Value;
	weight?: Value;
}

const given = (value: Value) => value !== undefined && value !== null && value !== '';

export function convertPackage(
	item: PackageInput,
	{ lengthUnit = 'in', weightUnit = 'lb', divisor = 139 }: { lengthUnit?: string; weightUnit?: string; divisor?: number } = {},
) {
	const sides = [item.length, item.width, item.height]
		.filter(given)
		.map(toNumber)
		.map((side) => (side === null ? null : lengthUnit === 'cm' ? side / CM_PER_INCH : side));
	const rawWeight = given(item.weight) ? toNumber(item.weight) : null;
	const weight = rawWeight === null ? null : weightUnit === 'kg' ? rawWeight * LB_PER_KG : rawWeight;
	const warnings = checkSize(sides, weight);
	if (given(item.weight) && rawWeight === null) {
		warnings.push('Weight is not a number');
	}
	const complete = sides.length === 3 && sides.every((side) => side !== null);
	const dims = sides as number[];
	const dimensionalWeight = complete ? (dims[0] * dims[1] * dims[2]) / divisor : null;
	return {
		lengthIn: complete ? round(dims[0]) : null,
		widthIn: complete ? round(dims[1]) : null,
		heightIn: complete ? round(dims[2]) : null,
		weightLb: weight === null ? null : round(weight, 3),
		dimensionalWeightLb: dimensionalWeight === null ? null : round(dimensionalWeight),
		billableWeightLb: dimensionalWeight === null || weight === null ? null : round(Math.max(dimensionalWeight, weight)),
		warnings,
	};
}

export interface ProductRow extends PackageInput {
	brand?: Value;
	mpn?: Value;
	upc?: Value;
}

export function checkRows(rows: ProductRow[]) {
	const results = rows.map((row) => {
		const issues: string[] = [];
		const brand = partKey(clean(row.brand));
		const mpnRaw = clean(row.mpn);
		const mpn = partKey(mpnRaw);
		if ('brand' in row && !brand) {
			issues.push('Brand is empty');
		}
		if ('mpn' in row) {
			if (!mpnRaw) {
				issues.push('MPN is empty');
			} else if (mpn.length < 3 || /^0+$/.test(mpn)) {
				issues.push('MPN is too short or contains only zeros');
			}
			if (mpnRaw && EXCEL_DAMAGED_MPN.test(mpnRaw)) {
				issues.push('MPN looks changed by Excel into a date or scientific notation');
			}
		}
		let code: string | null = null;
		let fixedUpc: string | null = null;
		if ('upc' in row) {
			const raw = clean(row.upc);
			if (!raw) {
				issues.push('UPC is empty');
			} else {
				const verdict = analyze(raw);
				if (UPC_ISSUES[verdict.kind]) {
					issues.push(UPC_ISSUES[verdict.kind]);
				}
				if (verdict.kind === 'restored') {
					fixedUpc = verdict.code;
				}
				if ((verdict.kind === 'valid' || verdict.kind === 'restored') && verdict.range) {
					issues.push(RANGE_ISSUES[verdict.range]);
				}
				if (verdict.kind === 'valid' || verdict.kind === 'restored') {
					code = verdict.code.padStart(14, '0');
				}
			}
		}
		const sideFields = (['length', 'width', 'height'] as const).filter((field) => field in row);
		const sides: Array<number | null> = [];
		if (sideFields.length > 0) {
			if (sideFields.some((field) => clean(row[field]) === '')) {
				issues.push('One or more dimensions are empty');
			} else {
				sides.push(...sideFields.map((field) => toNumber(row[field])));
			}
		}
		let weight: number | null = null;
		if ('weight' in row) {
			if (clean(row.weight) === '') {
				issues.push('Weight is empty');
			} else {
				weight = toNumber(row.weight);
				if (weight === null) {
					issues.push('Weight is not a number');
				}
			}
		}
		issues.push(...checkSize(sides, weight));
		const product = mpn.length >= 3 && !/^0+$/.test(mpn) ? `${brand}|${mpn}` : null;
		return { issues, fixedUpc, product, code };
	});
	const products = new Map<string, number>();
	const owners = new Map<string, Set<string | null>>();
	for (const result of results) {
		if (result.product) {
			products.set(result.product, (products.get(result.product) ?? 0) + 1);
		}
		if (result.code) {
			const set = owners.get(result.code) ?? new Set<string | null>();
			set.add(result.product);
			owners.set(result.code, set);
		}
	}
	return results.map((result) => {
		if (result.product && (products.get(result.product) ?? 0) > 1) {
			result.issues.push('Same brand and MPN appear on several rows');
		}
		if (result.code && (owners.get(result.code)?.size ?? 0) > 1) {
			result.issues.push('Same UPC appears on different products in this file');
		}
		return { issues: result.issues, fixedUpc: result.fixedUpc };
	});
}
