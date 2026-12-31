# proofsku-upc-tools

[![Test](https://github.com/proofsku/upc-tools/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/proofsku/upc-tools/actions/workflows/test.yml)
[![PyPI](https://img.shields.io/pypi/v/proofsku-upc-tools)](https://pypi.org/project/proofsku-upc-tools/)
[![License: MIT](https://img.shields.io/badge/license-MIT-12203f)](https://github.com/proofsku/upc-tools/blob/main/LICENSE)

Check UPC, EAN and GTIN codes in product data: check digits, leading zeros lost in Excel, scientific notation, UPC-E and GTIN to UPC. No dependencies, type information included. Also available [for JavaScript](https://www.npmjs.com/package/@proofsku/upc-tools).

## Install

```
pip install proofsku-upc-tools
```

Needs Python 3.9 or later. The import name is `upc_tools`.

## Use

```python
from upc_tools import analyze, describe, to_upc, check_digit

verdict = analyze("36000291452")
verdict.kind, verdict.code
# ('restored', '036000291452')

describe(analyze("036000291453"))
# 'Wrong check digit for a UPC-A. The mistake can be in any digit, so take the code from the original source instead of changing the last digit'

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

`Verdict` is a frozen dataclass. Fields that do not apply to the kind are `None`.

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

## API reference

### `analyze(raw) -> Verdict`

Reads one cell value, a string or a number, and says what it is. It does not raise on bad values: they get a kind that names the problem.

### `describe(verdict) -> str`

One English sentence about a verdict, for a report or an error message.

### `to_upc(raw) -> Conversion`

Returns a frozen dataclass with `upc`, `text` and `note`. `upc` is the 12-digit UPC-A or `None`, `text` gives the reason, and `note` is only set for restricted and coupon ranges.

### `check_digit(body) -> int`

The check digit for a code without its last digit. `with_check_digit(body)` returns the full code. Both expect a string of digits and raise `ValueError` on letters.

### `expand_upc_e(code) -> str`

The 12-digit UPC-A of an 8-digit UPC-E. It does not check the code, so run `analyze` first.

### `range_note(range_) -> str`

The note for `restricted` or `coupon`, or an empty string.

### `PAD_FORMULA`, `CHECK_DIGIT_FORMULA`

Excel formulas. The first puts lost zeros back in a column of 11-digit UPCs that starts in A2. The second returns TRUE when the 12-digit UPC in B2 has a correct check digit.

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

## Versions

Both packages follow [Semantic Versioning](https://semver.org). While the version is 0.x, a change that can break your code raises the middle number, and fixes raise the last one. The wording of `describe` can change in any release, so compare `kind`, not the text. Changes are listed in the [changelog](https://github.com/proofsku/upc-tools/blob/main/CHANGELOG.md).

JavaScript and Python are tested on every change against the same [set of example codes](https://github.com/proofsku/upc-tools/blob/main/testdata/codes.json).

## License

MIT. This library is published by [ProofSKU](https://proofsku.com), which checks whole auto parts product files.
