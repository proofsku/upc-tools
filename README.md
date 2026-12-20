# upc-tools

Small, dependency-free helpers for UPC, EAN and GTIN codes in product data, for Python and JavaScript.

They answer the questions that come up when a supplier file goes through Excel:

- Is the check digit right, and if not, what should it be?
- Did Excel drop the leading zeros (`36000291452` instead of `036000291452`)?
- Did the code turn into scientific notation (`3.60003E+10`)? Then the digits are gone and the code has to come from the original source.
- Is it a UPC-A, EAN-13, EAN-8, UPC-E or GTIN-14, and what is the UPC-A form of it, if any?

## Python

```
pip install proofsku-upc-tools
```

```python
from upc_tools import analyze, describe, to_upc, check_digit

verdict = analyze("36000291452")
verdict.kind, verdict.code
# ('restored', '036000291452')

describe(analyze("036000291453"))
# 'Wrong check digit for a UPC-A. The mistake can be in any digit, so take the code from the original source instead of changing the last digit'

describe(analyze("3.60003E+10"))
# 'Scientific notation: Excel has already lost digits, take the code from the original source'

to_upc("00036000291452").upc
# '036000291452'

check_digit("03600029145")
# 2
```

With pandas:

```python
import pandas as pd
from upc_tools import analyze, describe

df = pd.read_csv("supplier.csv", dtype=str, keep_default_na=False)
df["upc_status"] = df["UPC"].map(lambda v: describe(analyze(v)))
```

Read the file with `dtype=str`, otherwise pandas drops the leading zeros itself, and with `keep_default_na=False`, so empty cells stay empty instead of `nan`.

## JavaScript

```
npm install @proofsku/upc-tools
```

```js
import { analyze, describe, toUpc, checkDigit } from '@proofsku/upc-tools'

analyze('36000291452')
// { kind: 'restored', code: '036000291452' }

describe(analyze('036000291453'))
// 'Wrong check digit for a UPC-A. The mistake can be in any digit, so take the code from the original source instead of changing the last digit'

toUpc('04252614').upc
// '042100005264'
```

## What `analyze` returns

| kind | Meaning |
|---|---|
| `valid` | Valid code, with `format` (UPC-A, EAN-13, EAN-8, UPC-E, EAN-8 or UPC-E, GTIN-14, UPC-A or EAN-13 in 14-digit form), `code` and, for codes Google Merchant Center does not accept, `range`: `restricted` (prefix 02, 04 or 2) or `coupon` (prefix 05, 98 or 99) |
| `restored` | 10 or 11 digits that become a valid UPC-A when the lost leading zeros are put back, with `code` and `range` like `valid` |
| `bad-check` | Wrong check digit. No corrected code is given: the mistake can be in any digit |
| `bad-length` | Not 8, 12, 13 or 14 digits, or 10 or 11 digits that do not become a valid UPC-A with zeros in front |
| `scientific` | Scientific notation such as `3.60003E+10`: the digits cannot be recovered. A value that still shows every digit, such as `3.6000291452E+10`, is read as the full code instead |
| `repeated` | All digits the same, such as `000000000000` |
| `placeholder` | Almost all zeros, such as `000000000017`: not a real code |
| `not-digits` | Contains letters or other characters |
| `empty` | Empty value |

Spaces, non-breaking spaces, dashes, a trailing `.0` and Excel text wrappers such as `="036000291452"` or `'036000291452` are ignored.

A valid check digit means the code is well formed. It does not show that the code was issued to your brand or product: look that up in [Verified by GS1](https://www2.gs1.org/services/verified-by-gs1).

## Excel formulas

`PAD_FORMULA` puts lost zeros back in a column of 11-digit UPCs, and `CHECK_DIGIT_FORMULA` returns TRUE when a 12-digit UPC in B2 has a correct check digit.

## Agent skill

[`skills/supplier-file-check`](skills/supplier-file-check/SKILL.md) is an Agent Skill for Claude Code and other AI agents. It checks a whole supplier product file (CSV or XLSX) with this library plus part number, size and weight checks, and writes a report next to the file without changing your values.

```
npx skills add proofsku/upc-tools
```

## MCP server

[`mcp`](mcp/README.md) is an MCP server with the same checks for AI assistants: UPC codes from spreadsheets, package sizes and weights (with dimensional weight), and whole product rows. It runs locally and needs no API key.

```
claude mcp add supplier-check -- npx -y @proofsku/supplier-check-mcp
```

## n8n node

[`n8n`](n8n/README.md) is an n8n community node with the same checks for workflows: UPC codes, package sizes and weights, and whole product rows. Install it in self-hosted n8n under Settings, Community Nodes: `@proofsku/n8n-nodes-supplier-check`.

## GitHub Action

[UPC check for CSV files](https://github.com/marketplace/actions/upc-check-for-csv-files) runs the same checks on CSV and TSV files in a repository and marks each bad code on its line in the pull request: `uses: proofsku/upc-check-action@v1`. Source: [proofsku/upc-check-action](https://github.com/proofsku/upc-check-action).

## Online versions

The same checks run in the free browser tools at [proofsku.com/tools](https://proofsku.com/tools): UPC check digit calculator, UPC leading zeros fixer and GTIN to UPC converter. [ProofSKU](https://proofsku.com) also checks whole auto parts product files (UPCs, part numbers, sizes and weights). This library is published by ProofSKU.

The browser tools are listed in [awesome-amazon-seller](https://github.com/ScaleLeap/awesome-amazon-seller), a curated list of tools for Amazon sellers.

## Guides

Background on the problems this library checks for:

- [Why Excel drops UPC leading zeros and how to get them back](https://proofsku.com/guides/upc-leading-zeros-excel)
- [Excel shows a UPC as 1.23457E+11: how to get the full code back](https://proofsku.com/guides/excel-upc-scientific-notation)
- [UPC vs EAN vs GTIN: what the difference is and which one to use](https://proofsku.com/guides/upc-vs-ean-vs-gtin)
- [EAN to UPC: when an EAN-13 converts to a UPC and when it cannot](https://proofsku.com/guides/ean-to-upc)
- [UPC-E to UPC-A: how to expand an 8-digit UPC to 12 digits](https://proofsku.com/guides/upc-e-to-upc-a)
- [GTIN-14 and case pack barcodes: why a 14-digit code is not the item UPC](https://proofsku.com/guides/gtin-14-case-pack-barcode)
- [What the numbers on a UPC mean](https://proofsku.com/guides/what-upc-numbers-mean)

## License

MIT
