<p align="center">
  <img src="assets/banner.svg" alt="upc-tools: UPC, EAN and GTIN checks for product data that went through Excel" width="100%">
</p>

[![Test](https://github.com/proofsku/upc-tools/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/proofsku/upc-tools/actions/workflows/test.yml)
[![npm](https://img.shields.io/npm/v/@proofsku/upc-tools)](https://www.npmjs.com/package/@proofsku/upc-tools)
[![PyPI](https://img.shields.io/pypi/v/proofsku-upc-tools)](https://pypi.org/project/proofsku-upc-tools/)
[![License: MIT](https://img.shields.io/badge/license-MIT-12203f)](https://github.com/proofsku/upc-tools/blob/main/LICENSE)

Find out what is wrong with a UPC, EAN or GTIN code in a supplier file, and get the full code back when that is really possible.

- **Repairs only what can be checked.** Lost leading zeros come back when the check digit confirms them.
- **Does not guess.** A wrong check digit can come from a mistake in any digit, so no corrected code is suggested.
- **Same answers in JavaScript and Python.** Both are tested against one set of example codes.
- **No dependencies**, with type information in both packages.

## Quick start

### JavaScript

```
npm install @proofsku/upc-tools
```

```js
import { analyze, describe, toUpc } from '@proofsku/upc-tools'

analyze('36000291452')
// { kind: 'restored', code: '036000291452' }

describe(analyze('3.60003E+10'))
// 'Scientific notation: Excel has already lost digits, take the code from the original source'

toUpc('04252614').upc
// '042100005264'
```

[JavaScript documentation](js/README.md)

### Python

```
pip install proofsku-upc-tools
```

```python
from upc_tools import analyze, describe, to_upc

analyze("36000291452").code
# '036000291452'

describe(analyze("3.60003E+10"))
# 'Scientific notation: Excel has already lost digits, take the code from the original source'

to_upc("04252614").upc
# '042100005264'
```

[Python documentation](python/README.md), with a pandas example

## Use it where you work

| Tool | What it is for | Start here |
|---|---|---|
| [JavaScript library](js/README.md) | Node.js and browser code | `npm install @proofsku/upc-tools` |
| [Python library](python/README.md) | Scripts and pandas | `pip install proofsku-upc-tools` |
| [GitHub Action](https://github.com/proofsku/upc-check-action) | Bad codes marked on their line in a pull request | `uses: proofsku/upc-check-action@v1` |
| [MCP server](mcp/README.md) | UPC, size, weight and whole row checks for AI assistants | `npx -y @proofsku/supplier-check-mcp` |
| [n8n node](n8n/README.md) | The same checks in n8n workflows | `@proofsku/n8n-nodes-supplier-check` |
| [Agent Skill](skills/supplier-file-check/SKILL.md) | A report on a whole CSV or XLSX file from Claude Code and other agents | `npx skills add proofsku/upc-tools` |
| [Browser tools](https://proofsku.com/tools) | Single codes and pasted columns, nothing to install | [proofsku.com/tools](https://proofsku.com/tools) |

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

## Supported formats

| Format | Digits | UPC-A form |
|---|---|---|
| UPC-A | 12 | The code itself |
| UPC-E | 8, starts with 0 or 1 | Always, by expanding it |
| EAN-13 | 13 | Only when it starts with 0 |
| EAN-8 | 8 | None |
| GTIN-14 | 14 | Only when it starts with 00 |

## Which conversions are safe

| Input | What `toUpc` / `to_upc` gives | Check it yourself? |
|---|---|---|
| UPC-A, EAN-13 that starts with 0, GTIN-14 that starts with 00 | The same code as 12 digits | No |
| UPC-E | Its full UPC-A | No |
| 10 or 11 digits with a matching check digit | The UPC with its zeros back | Yes, on a sample: about 1 in 10 random numbers passes the check digit by chance |
| 8 digits valid both as EAN-8 and as UPC-E | The UPC-A of the UPC-E reading | Yes, look at the barcode on the package |
| Wrong check digit, wrong length, scientific notation with lost digits | No code | Take the code from the original source |
| Other EAN-13, EAN-8 and GTIN-14 codes | No code | There is no UPC-A form. For a case GTIN-14, ask the supplier for the item UPC |

## Guides

Background on the problems this library checks for:

- [Why Excel drops UPC leading zeros and how to get them back](https://proofsku.com/guides/upc-leading-zeros-excel)
- [Excel shows a UPC as 1.23457E+11: how to get the full code back](https://proofsku.com/guides/excel-upc-scientific-notation)
- [UPC vs EAN vs GTIN: what the difference is and which one to use](https://proofsku.com/guides/upc-vs-ean-vs-gtin)
- [EAN to UPC: when an EAN-13 converts to a UPC and when it cannot](https://proofsku.com/guides/ean-to-upc)
- [UPC-E to UPC-A: how to expand an 8-digit UPC to 12 digits](https://proofsku.com/guides/upc-e-to-upc-a)
- [GTIN-14 and case pack barcodes: why a 14-digit code is not the item UPC](https://proofsku.com/guides/gtin-14-case-pack-barcode)
- [What the numbers on a UPC mean](https://proofsku.com/guides/what-upc-numbers-mean)

## Versions

Both packages follow [Semantic Versioning](https://semver.org). While the version is 0.x, a change that can break your code raises the middle number, and fixes raise the last one. The wording of `describe` can change in any release, so compare `kind`, not the text. Changes are listed in the [changelog](https://github.com/proofsku/upc-tools/blob/main/CHANGELOG.md).

JavaScript and Python are tested on every change against the same [set of example codes](https://github.com/proofsku/upc-tools/blob/main/testdata/codes.json).

## Contributing

Found a wrong verdict? [Open an issue](https://github.com/proofsku/upc-tools/issues/new/choose) with the code. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run the tests, and [SECURITY.md](SECURITY.md) how to report a security problem.

## License

[MIT](LICENSE). This library is published by [ProofSKU](https://proofsku.com), which checks whole auto parts product files.
