import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { checkCode, checkRows, convertPackage, type ProductRow, type Value } from './checks';

const ROW_FIELDS = ['brand', 'mpn', 'upc', 'length', 'width', 'height', 'weight'] as const;

const valueField = (
	name: string,
	displayName: string,
	description: string,
	operations: string[],
	placeholder: string,
): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	default: '',
	placeholder,
	description,
	displayOptions: { show: { operation: operations } },
});

export class SupplierCheck implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ProofSKU Supplier Check',
		name: 'supplierCheck',
		icon: { light: 'file:supplierCheck.svg', dark: 'file:supplierCheck.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Check supplier product data: UPCs broken by Excel, part numbers turned into dates, impossible package sizes and weights',
		defaults: {
			name: 'Supplier Check',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Check UPC',
						value: 'checkUpc',
						description: 'Check a UPC, EAN or GTIN code and restore leading zeros lost in Excel',
						action: 'Check a UPC code',
					},
					{
						name: 'Check Package Size',
						value: 'checkPackage',
						description: 'Convert sizes and weight to inches and pounds, calculate dimensional weight and flag impossible values',
						action: 'Check a package size',
					},
					{
						name: 'Check Product Rows',
						value: 'checkRows',
						description: 'Check all incoming items as rows of one supplier file, including duplicates across rows',
						action: 'Check product rows',
					},
				],
				default: 'checkUpc',
			},
			valueField('upc', 'UPC', 'The UPC, EAN or GTIN code, usually an expression such as {{ $json.UPC }}', ['checkUpc'], '{{ $json.UPC }}'),
			valueField('length', 'Length', 'Package length', ['checkPackage'], '{{ $json.Length }}'),
			valueField('width', 'Width', 'Package width', ['checkPackage'], '{{ $json.Width }}'),
			valueField('height', 'Height', 'Package height', ['checkPackage'], '{{ $json.Height }}'),
			valueField('weight', 'Weight', 'Package weight', ['checkPackage'], '{{ $json.Weight }}'),
			{
				displayName: 'Length Unit',
				name: 'lengthUnit',
				type: 'options',
				options: [
					{ name: 'Inches', value: 'in' },
					{ name: 'Centimeters', value: 'cm' },
				],
				default: 'in',
				displayOptions: { show: { operation: ['checkPackage'] } },
			},
			{
				displayName: 'Weight Unit',
				name: 'weightUnit',
				type: 'options',
				options: [
					{ name: 'Pounds', value: 'lb' },
					{ name: 'Kilograms', value: 'kg' },
				],
				default: 'lb',
				displayOptions: { show: { operation: ['checkPackage'] } },
			},
			{
				displayName: 'Dimensional Weight Divisor',
				name: 'divisor',
				type: 'number',
				default: 139,
				description: 'Cubic inches per pound. Carriers set their own divisor, 139 is common in the US.',
				displayOptions: { show: { operation: ['checkPackage'] } },
			},
			{
				displayName:
					'Map each field to a column of the incoming items. Leave a field empty if the file does not have that column. Sizes are read as inches and weight as pounds.',
				name: 'rowsNotice',
				type: 'notice',
				default: '',
				displayOptions: { show: { operation: ['checkRows'] } },
			},
			valueField('rowBrand', 'Brand', 'Brand column', ['checkRows'], '{{ $json.Brand }}'),
			valueField('rowMpn', 'Part Number (MPN)', 'Manufacturer part number column', ['checkRows'], '{{ $json.MPN }}'),
			valueField('rowUpc', 'UPC', 'UPC, EAN or GTIN column', ['checkRows'], '{{ $json.UPC }}'),
			valueField('rowLength', 'Length (in)', 'Package length column in inches', ['checkRows'], '{{ $json.Length }}'),
			valueField('rowWidth', 'Width (in)', 'Package width column in inches', ['checkRows'], '{{ $json.Width }}'),
			valueField('rowHeight', 'Height (in)', 'Package height column in inches', ['checkRows'], '{{ $json.Height }}'),
			valueField('rowWeight', 'Weight (lb)', 'Package weight column in pounds', ['checkRows'], '{{ $json.Weight }}'),
			{
				displayName: 'Output Field',
				name: 'outputField',
				type: 'string',
				default: 'supplierCheck',
				description: 'Name of the field added to each item with the result',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const operation = this.getNodeParameter('operation', 0) as string;
		const output: INodeExecutionData[] = [];

		if (operation === 'checkRows') {
			const rows: ProductRow[] = items.map((_, itemIndex) => {
				const row: ProductRow = {};
				for (const field of ROW_FIELDS) {
					const name = `row${field[0].toUpperCase()}${field.slice(1)}`;
					const raw = this.getNodeParameter(name, itemIndex, '', { rawExpressions: true }) as string;
					if (raw !== '') {
						row[field] = this.getNodeParameter(name, itemIndex, '') as Value;
					}
				}
				return row;
			});
			const results = checkRows(rows);
			items.forEach((item, itemIndex) => {
				const outputField = this.getNodeParameter('outputField', itemIndex) as string;
				output.push({
					json: { ...item.json, [outputField]: results[itemIndex] as unknown as IDataObject },
					pairedItem: { item: itemIndex },
				});
			});
			return [output];
		}

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const outputField = this.getNodeParameter('outputField', itemIndex) as string;
				let result: IDataObject;
				if (operation === 'checkUpc') {
					result = checkCode(this.getNodeParameter('upc', itemIndex, '') as Value);
				} else if (operation === 'checkPackage') {
					result = convertPackage(
						{
							length: this.getNodeParameter('length', itemIndex, '') as Value,
							width: this.getNodeParameter('width', itemIndex, '') as Value,
							height: this.getNodeParameter('height', itemIndex, '') as Value,
							weight: this.getNodeParameter('weight', itemIndex, '') as Value,
						},
						{
							lengthUnit: this.getNodeParameter('lengthUnit', itemIndex) as string,
							weightUnit: this.getNodeParameter('weightUnit', itemIndex) as string,
							divisor: this.getNodeParameter('divisor', itemIndex) as number,
						},
					);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, { itemIndex });
				}
				output.push({
					json: { ...items[itemIndex].json, [outputField]: result },
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					output.push({ json: { ...items[itemIndex].json }, error, pairedItem: { item: itemIndex } });
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}
		return [output];
	}
}
