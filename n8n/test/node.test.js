const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SupplierCheck } = require('../dist/nodes/SupplierCheck/SupplierCheck.node.js');
const { checkRows, convertPackage, checkCode } = require('../dist/nodes/SupplierCheck/checks.js');

function run(items, parameters) {
	const node = new SupplierCheck();
	const context = {
		getInputData: () => items.map((json) => ({ json })),
		getNodeParameter: (name, itemIndex, fallback, options) => {
			const value = parameters[name];
			if (typeof value === 'function') {
				return options && options.rawExpressions ? '={{ expression }}' : value(items[itemIndex]);
			}
			return value === undefined ? fallback : value;
		},
		getNode: () => ({ name: 'Supplier Check' }),
		continueOnFail: () => false,
	};
	return node.execute.call(context).then((result) => result[0].map((item) => item.json));
}

test('checkCode restores lost zeros only with a valid check digit', () => {
	assert.equal(checkCode('36000291452').fixed, '036000291452');
	assert.equal(checkCode('36000291453').fixed, null);
	assert.equal(checkCode('3.6E+10').status, 'scientific');
	assert.equal(checkCode('00036000291452').upcA, '036000291452');
});

test('checkCode never suggests a code and flags placeholders and ranges', () => {
	assert.doesNotMatch(checkCode('036000291453').message, /036000291452/);
	assert.doesNotMatch(checkCode('10036000291459').upcANote, /036000291452/);
	assert.equal(checkCode('000000000017').status, 'placeholder');
	assert.equal(checkCode('3.6000291452E+10').fixed, '036000291452');
	assert.equal(checkCode('3.60003E+10').status, 'scientific');
	assert.match(checkCode('212345678909').message, /restricted range/);
	assert.ok(checkRows([{ upc: '512345678900' }])[0].issues.includes('UPC is in a coupon range that Google Merchant Center does not accept'));
});

test('convertPackage converts metric and warns about impossible values', () => {
	const metric = convertPackage({ length: 25.4, width: 20.32, height: 15.24, weight: 2 }, { lengthUnit: 'cm', weightUnit: 'kg' });
	assert.deepEqual([metric.lengthIn, metric.widthIn, metric.heightIn, metric.dimensionalWeightLb], [10, 8, 6, 3.45]);
	assert.deepEqual(convertPackage({ length: 10, width: 10, height: 10, weight: 5 }).warnings, ['Dimensions look like a placeholder cube']);
	assert.match(convertPackage({ length: 2, width: 2, height: 40, weight: 900 }).warnings[0], /solid lead/);
});

test('checkRows finds duplicates and Excel damage across rows', () => {
	const results = checkRows([
		{ brand: 'Northline', mpn: 'NL-1', upc: '036000291452' },
		{ brand: 'Redpoint', mpn: 'RP-2', upc: '036000291452' },
		{ brand: 'N/A', mpn: '12-Mar', upc: '12345678905' },
	]);
	assert.deepEqual(results[0].issues, ['Same UPC appears on different products in this file']);
	assert.ok(results[2].issues.includes('Brand is empty'));
	assert.ok(results[2].issues.includes('MPN looks changed by Excel into a date or scientific notation'));
	assert.equal(results[2].fixedUpc, '012345678905');
});

test('the node adds a result field to every item', async () => {
	const upc = await run([{ UPC: '36000291452' }], { operation: 'checkUpc', upc: (item) => item.UPC, outputField: 'supplierCheck' });
	assert.equal(upc[0].UPC, '36000291452');
	assert.equal(upc[0].supplierCheck.fixed, '036000291452');

	const sizes = await run([{ L: '25.4', W: '20.32', H: '15.24', KG: '2' }], {
		operation: 'checkPackage',
		length: (item) => item.L,
		width: (item) => item.W,
		height: (item) => item.H,
		weight: (item) => item.KG,
		lengthUnit: 'cm',
		weightUnit: 'kg',
		divisor: 139,
		outputField: 'size',
	});
	assert.equal(sizes[0].size.lengthIn, 10);

	const rows = await run(
		[
			{ Brand: 'Acme', MPN: 'AC-1', UPC: '036000291452' },
			{ Brand: 'Acme', MPN: 'AC-1', UPC: '036000291452' },
		],
		{
			operation: 'checkRows',
			rowBrand: (item) => item.Brand,
			rowMpn: (item) => item.MPN,
			rowUpc: (item) => item.UPC,
			rowLength: '',
			rowWidth: '',
			rowHeight: '',
			rowWeight: '',
			outputField: 'supplierCheck',
		},
	);
	assert.deepEqual(rows[0].supplierCheck.issues, ['Same brand and MPN appear on several rows']);
});
