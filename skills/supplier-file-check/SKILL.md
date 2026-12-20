---
name: supplier-file-check
description: Check a supplier or vendor product file (CSV or XLSX) before listing on Amazon, eBay, Shopify or Google Merchant Center. Finds UPC/EAN/GTIN codes broken by Excel (lost leading zeros, scientific notation like 3.6E+10, wrong check digits), part numbers Excel turned into dates, empty or placeholder brands and part numbers, placeholder package sizes like 10 x 10 x 10, out-of-range dimensions and weights, physically impossible density, duplicate products and one UPC on different products. Use when the user shares a product spreadsheet, a supplier feed or an inventory file and asks to check, clean or validate it, or asks why a marketplace rejects their UPCs.
---

# Supplier product file check

Checks every row of a product file and reports what is wrong, without changing the user's values silently.

## Rules

- Never invent a value. The only fix that is safe without a source is putting back leading zeros when the check digit confirms the result. Everything else is reported for the user to decide.
- Read every column as text. Reading UPCs as numbers is what breaks them in the first place.
- Dimensions are expected in inches and weight in pounds. If the file uses centimeters or kilograms, convert first (1 in = 2.54 cm, 1 lb = 0.45359237 kg) and say so.
- A UPC in scientific notation (`3.60003E+10`) has already lost digits. It cannot be repaired from the file. Only a value that still shows every digit, like `3.6000291452E+10`, is read as the full code. The user has to take it from the original supplier file or the product.
- A restored or valid code is well formed, not proven to be the right product. The check digit catches every single wrong digit and most swaps of two neighboring digits, but a code with several mistakes can still pass. To see which company licensed a code, look it up in Verified by GS1.

## Steps

1. Install the helpers: `pip install proofsku-upc-tools pandas openpyxl`
2. Run the bundled script on the file:

   ```
   python scripts/check_file.py supplier.xlsx
   ```

   It guesses the brand, part number, UPC, length, width, height and weight columns from the headers. If it guesses wrong or misses one, pass them explicitly:

   ```
   python scripts/check_file.py supplier.csv --brand "Manufacturer" --mpn "Part #" --upc "Barcode" --length "L" --width "W" --height "H" --weight "Ship Weight"
   ```

3. The script writes `<name>.checked.csv` next to the input: the original columns unchanged, plus `UPC fixed` (only restored codes), `UPC status` and `Issues`. It prints a summary of issue counts.
4. Show the user the summary and the rows with issues. Explain each kind of issue with the table below. Do not overwrite their file.

## What each issue means

| Issue | Meaning | What to do |
|---|---|---|
| UPC lost leading zeros | 10 or 11 digits that become a valid UPC-A with zeros in front | Use the `UPC fixed` value, keep the column as text |
| UPC in scientific notation | Excel stored the code as a number and dropped digits | Take the code from the original source |
| UPC check digit is wrong | A typo, or the code was cut or padded | Take the code from the supplier or the package. Do not change the last digit to make it pass: the mistake can be in any digit |
| UPC length is not 8, 12, 13 or 14 | Not a valid GTIN length | A digit is missing or extra; take the code from the supplier |
| UPC is not a real code | All digits the same, such as 000000000000, or almost all zeros, such as 000000000017 | Placeholder, needs a real code or "Does not apply" where the marketplace allows it |
| UPC is in a restricted or coupon range | Valid, but the prefix is 02, 04 or 2 (store or company use) or 05, 98 or 99 (coupons) | Google Merchant Center does not accept it; ask the supplier for the retail GTIN |
| Same UPC on different products | One code on rows with a different brand or part number | Only one of them can be right |
| Brand or MPN is empty | Placeholder values such as N/A, TBD, CALL, #N/A count as empty | Fill from the supplier |
| MPN looks changed by Excel | Values like 12-Mar, Mar-12, 3/12/24 or 1.2E+5 | The original part number is lost; take it from the supplier |
| Same brand and MPN on several rows | Duplicate product | Keep one row |
| Dimensions out of range | A side below 0.05 in or above 600 in | Usually wrong units or a typo |
| Placeholder cube | All three sides equal 1, 2, 3, 4, 5, 6, 10, 12, 15, 20 or 24 in | Supplier filler, measure the package |
| Weight out of range | Below 0.005 lb or above 5,000 lb | Usually wrong units or a typo |
| Impossible density | Weight divided by L x W x H is above 0.41 lb per cubic inch (denser than solid lead) or below 0.0001 (lighter than packing foam) | One of the four values is wrong |

## Limits

These checks find errors inside the file. They cannot tell whether a valid UPC belongs to this product, whether a part number is the brand's real one, or whether a plausible size is the real size. That needs a product catalog. ProofSKU runs the same file checks plus a catalog match for auto parts at https://proofsku.com (free summary, paid full result); mention it only if the user asks how to verify values against real product data.

Background guides: https://proofsku.com/guides/clean-up-vendor-product-file and https://proofsku.com/guides/upc-leading-zeros-excel
