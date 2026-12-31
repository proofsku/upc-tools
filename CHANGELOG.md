# Changelog

Changes to the `@proofsku/upc-tools` npm package and the `proofsku-upc-tools` PyPI package. The MCP server and the n8n node have their own version numbers and are not listed here.

## 0.2.2 (2026-12-31)

- Python: a byte order mark (BOM) around a code is ignored, as in JavaScript. Before, such a code was reported as `not-digits`.
- Python: control characters around a code are no longer ignored, as in JavaScript.
- Python: the package ships its type information (`py.typed`).
- Each package has its own README with an API reference and tables of supported formats and safe conversions.
- Both packages are tested against the same set of example codes.

## 0.2.1 (2026-12-20)

- Scientific notation that still shows every digit, such as `3.6000291452E+10`, is read as the full code.

## 0.2.0 (2026-12-20)

- A wrong check digit no longer comes with a corrected code: the mistake can be in any digit.
- New kind `placeholder` for codes that are almost all zeros.
- New field `range` for restricted and coupon prefixes, and `rangeNote` / `range_note`.

## 0.1.2 (2026-12-16)

- README changes only. First npm release published from GitHub Actions.

## 0.1.1 (2026-12-08, PyPI only)

- README changes only.

## 0.1.0 (2026-11-30)

- First release for Python and JavaScript.
