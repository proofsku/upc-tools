# supplier-check-mcp

[![Test](https://github.com/proofsku/upc-tools/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/proofsku/upc-tools/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/@proofsku/supplier-check-mcp)](https://www.npmjs.com/package/@proofsku/supplier-check-mcp)
[![License: MIT](https://img.shields.io/badge/license-MIT-12203f)](https://github.com/proofsku/upc-tools/blob/main/LICENSE)

An MCP server that checks rows of a supplier product file before you list them on Amazon, eBay, Shopify or Google Merchant Center. It runs locally, needs no API key and sends nothing anywhere.

## Tools

| Tool | What it does |
|---|---|
| `check_upc_codes` | UPC, EAN and GTIN codes from a spreadsheet: lost leading zeros (restored only when the check digit confirms them), scientific notation such as `3.6E+10`, wrong check digits and lengths, placeholders like `000000000000`, and the UPC-A form of EAN-13, GTIN-14 and UPC-E codes |
| `check_package_sizes` | Length, width, height and weight to inches and pounds (from centimeters and kilograms if needed), dimensional weight (divisor 139 by default) and billable weight, with warnings for values that cannot be real |
| `check_product_rows` | Whole rows with brand, part number, UPC, sizes and weight: empty or placeholder values (N/A, TBD, CALL), part numbers Excel turned into dates, UPC errors, size and weight errors, duplicate products and one UPC on different products |

Values that cannot be real: a side outside 0.05 to 600 in, a weight outside 0.005 to 5,000 lb, a cube with equal sides of 1, 2, 3, 4, 5, 6, 10, 12, 15, 20 or 24 in (a common placeholder), and a density above 0.41 lb per cubic inch (denser than solid lead) or below 0.0001 (lighter than packing foam).

The server never changes a value. The only fix it suggests is a UPC with its lost leading zeros put back, and only when the check digit is valid after that.

## Install

Claude Code:

```
claude mcp add supplier-check -- npx -y @proofsku/supplier-check-mcp
```

Claude Desktop, Cursor and other clients (`mcpServers` in the client's config file):

```json
{
  "mcpServers": {
    "supplier-check": {
      "command": "npx",
      "args": ["-y", "@proofsku/supplier-check-mcp"]
    }
  }
}
```

## Limits

These checks find errors inside the data. They cannot tell whether a valid UPC belongs to the product or whether a plausible size is the real one. [ProofSKU](https://proofsku.com) runs the same checks on whole auto parts files and also compares them with a product catalog. This server is published by ProofSKU.

The UPC logic comes from [upc-tools](https://github.com/proofsku/upc-tools), the same library as the free browser tools at [proofsku.com/tools](https://proofsku.com/tools).

## License

MIT
