# @proofsku/n8n-nodes-supplier-check

[![Test](https://github.com/proofsku/upc-tools/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/proofsku/upc-tools/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/@proofsku/n8n-nodes-supplier-check)](https://www.npmjs.com/package/@proofsku/n8n-nodes-supplier-check)
[![License: MIT](https://img.shields.io/badge/license-MIT-12203f)](https://github.com/proofsku/upc-tools/blob/main/LICENSE)

An [n8n](https://n8n.io) community node that checks supplier product data before you list it on Amazon, eBay, Shopify or Google Merchant Center. It runs inside your workflow, has no dependencies and sends nothing anywhere.

## Operations

| Operation | What it does |
|---|---|
| Check UPC | Checks a UPC, EAN or GTIN code: lost leading zeros (restored only when the check digit confirms them), scientific notation such as `3.6E+10` (digits lost, cannot be restored), wrong check digits and lengths, placeholders like `000000000000`, and the UPC-A form of EAN-13, GTIN-14 and UPC-E codes |
| Check Package Size | Converts length, width, height and weight to inches and pounds (from centimeters and kilograms if needed), calculates dimensional weight (divisor 139 by default) and billable weight, and warns about values that cannot be real |
| Check Product Rows | Treats all incoming items as rows of one supplier file and checks brand, part number, UPC, sizes and weight: empty or placeholder values (N/A, TBD, CALL), part numbers Excel turned into dates, UPC errors, size and weight errors, duplicate products and one UPC on different products |

Each item keeps its fields and gets one more (`supplierCheck` by default) with the result. The node never changes a value; the only fix it suggests is a UPC with its lost leading zeros put back.

Values that cannot be real: a side outside 0.05 to 600 in, a weight outside 0.005 to 5,000 lb, a cube with equal sides of 1, 2, 3, 4, 5, 6, 10, 12, 15, 20 or 24 in, and a density above 0.41 lb per cubic inch (denser than solid lead) or below 0.0001 (lighter than packing foam).

## Install

Self-hosted n8n: **Settings → Community Nodes → Install**, enter `@proofsku/n8n-nodes-supplier-check`.

## Example

Read a supplier CSV with **Extract from File**, then add **ProofSKU Supplier Check** with the operation **Check Product Rows** and map the fields, for example Brand to `{{ $json.Brand }}` and UPC to `{{ $json.UPC }}`. Filter on `{{ $json.supplierCheck.issues.length > 0 }}` to get the rows to fix.

## Limits

These checks find errors inside the data. They cannot tell whether a valid UPC belongs to the product or whether a plausible size is the real one. [ProofSKU](https://proofsku.com) runs the same checks on whole auto parts files and also compares them with a product catalog. This node is published by ProofSKU.

The UPC logic is the same as in [upc-tools](https://github.com/proofsku/upc-tools) and the free browser tools at [proofsku.com/tools](https://proofsku.com/tools).

## License

MIT
