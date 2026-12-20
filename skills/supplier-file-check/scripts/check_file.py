import argparse
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd
from upc_tools import analyze, describe

ALIASES = {
    "brand": ["brand", "brand name", "manufacturer", "mfr", "mfg", "make", "vendor", "manufacturer name"],
    "mpn": ["mpn", "part number", "part no", "part #", "part", "manufacturer part number", "mfr part number", "mfg part number", "sku", "item number", "model"],
    "upc": ["upc", "upc code", "ean", "gtin", "barcode", "upc/ean", "product id", "p:upc"],
    "length": ["length", "package length", "pkg length", "box length", "l"],
    "width": ["width", "package width", "pkg width", "box width", "w"],
    "height": ["height", "package height", "pkg height", "box height", "h"],
    "weight": ["weight", "package weight", "pkg weight", "shipping weight", "ship weight", "item weight", "weight lb", "weight lbs"],
}

EMPTY = {
    "N/A", "NA", "N.A.", "N.A", "#N/A", "-", "--", "---", "...", "?", "TBD", "TBA", "NONE", "NIL", "NULL",
    "UNKNOWN", "NOT AVAILABLE", "NOT APPLICABLE", "NO DATA", "CALL", "DOES NOT APPLY", "CALL FOR PRICE",
    "CALL FOR PRICING", "#VALUE!", "#REF!", "#DIV/0!", "#NAME?", "#NUM!", "#NULL!", "#SPILL!", "#CALC!",
    "#FIELD!", "#BLOCKED!", "#GETTING_DATA",
}

MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec"
EXCEL_DAMAGED_MPN = re.compile(
    rf"[0-9.]+[eE]\+[0-9]+|[0-9]{{1,2}}-(?i:{MONTHS})(-[0-9]{{2,4}})?|(?i:{MONTHS})-[0-9]{{1,4}}|[0-9]{{1,2}}/[0-9]{{1,2}}/[0-9]{{2,4}}"
)

PLACEHOLDER_SIDES = {1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 24}
MIN_SIDE, MAX_SIDE = 0.05, 600
MIN_WEIGHT, MAX_WEIGHT = 0.005, 5000
MIN_DENSITY, MAX_DENSITY = 0.0001, 0.41

UPC_ISSUES = {
    "scientific": "UPC in scientific notation, digits were lost",
    "not-digits": "UPC contains characters other than digits",
    "bad-length": "UPC length is not 8, 12, 13 or 14 digits",
    "bad-check": "UPC check digit is wrong",
    "repeated": "UPC is not a real code: all digits the same",
    "placeholder": "UPC is not a real code: almost all zeros, like a placeholder",
    "restored": "UPC lost leading zeros, restored in 'UPC fixed'",
}

RANGE_ISSUES = {
    "restricted": "UPC is in a restricted range that Google Merchant Center does not accept",
    "coupon": "UPC is in a coupon range that Google Merchant Center does not accept",
}


def header_key(name):
    return re.sub(r"[^a-z0-9#/: ]", "", re.sub(r"\(.*?\)", "", str(name).lower())).strip()


def detect(columns, explicit):
    found = {}
    keys = {column: header_key(column) for column in columns}
    for field, names in ALIASES.items():
        if explicit.get(field):
            if explicit[field] not in columns:
                sys.exit(f"Column not found: {explicit[field]}")
            found[field] = explicit[field]
            continue
        for name in names:
            match = next((column for column, key in keys.items() if key == name and column not in found.values()), None)
            if match is not None:
                found[field] = match
                break
    return found


def clean(value):
    text = "" if value is None else str(value).strip()
    return "" if text.upper() in EMPTY else text


def part_key(text):
    plain = unicodedata.normalize("NFD", text)
    plain = "".join(char for char in plain if not unicodedata.combining(char)).upper()
    return re.sub(r"[^A-Z0-9]", "", plain)


def number(text):
    text = re.sub(r"(?i)\s*(in|inch|inches|\"|lb|lbs|pounds?)\.?$", "", text.replace(",", "."))
    try:
        return float(text)
    except ValueError:
        return None


def read(path):
    if path.suffix.lower() in (".xlsx", ".xlsm", ".xls"):
        return pd.read_excel(path, dtype=str, keep_default_na=False)
    return pd.read_csv(path, dtype=str, keep_default_na=False, sep=None, engine="python", encoding="utf-8-sig")


def check(frame, columns):
    issues = [[] for _ in range(len(frame))]
    fixed = [""] * len(frame)
    status = [""] * len(frame)
    products = []
    codes = []
    for index, row in enumerate(frame.to_dict("records")):
        value = {field: clean(row[column]) for field, column in columns.items()}
        problems = issues[index]
        brand = part_key(value.get("brand", ""))
        mpn_raw = value.get("mpn", "")
        mpn = part_key(mpn_raw)
        if "brand" in columns and not brand:
            problems.append("Brand is empty")
        if "mpn" in columns:
            if not mpn_raw:
                problems.append("MPN is empty")
            elif len(mpn) < 3 or set(mpn) == {"0"}:
                problems.append("MPN is too short or only zeros")
            if EXCEL_DAMAGED_MPN.fullmatch(mpn_raw):
                problems.append("MPN looks changed by Excel into a date or scientific notation")
        code = None
        if "upc" in columns:
            raw = value.get("upc", "")
            if not raw:
                problems.append("UPC is empty")
            else:
                verdict = analyze(raw)
                status[index] = describe(verdict)
                if verdict.kind in UPC_ISSUES:
                    problems.append(UPC_ISSUES[verdict.kind])
                if verdict.kind == "restored":
                    fixed[index] = verdict.code
                if getattr(verdict, "range", None) in RANGE_ISSUES:
                    problems.append(RANGE_ISSUES[verdict.range])
                if verdict.kind in ("valid", "restored"):
                    code = verdict.code.zfill(14)
        sides = [value.get(field, "") for field in ("length", "width", "height") if field in columns]
        dims = None
        if sides:
            if any(not side for side in sides):
                problems.append("One or more dimensions are empty")
            else:
                parsed = [number(side) for side in sides]
                if any(side is None for side in parsed) or any(side < MIN_SIDE or side > MAX_SIDE for side in parsed):
                    problems.append("Dimensions are not numbers or are out of range (0.05 to 600 in)")
                elif len(parsed) == 3:
                    dims = parsed
                    if parsed[0] == parsed[1] == parsed[2] and parsed[0] in PLACEHOLDER_SIDES:
                        problems.append("Dimensions look like a placeholder cube")
        weight = None
        if "weight" in columns:
            raw = value.get("weight", "")
            if not raw:
                problems.append("Weight is empty")
            else:
                weight = number(raw)
                if weight is None or weight < MIN_WEIGHT or weight > MAX_WEIGHT:
                    problems.append("Weight is not a number or is out of range (0.005 to 5,000 lb)")
                    weight = None
        if dims and weight and "Dimensions look like a placeholder cube" not in problems:
            density = weight / (dims[0] * dims[1] * dims[2])
            if density > MAX_DENSITY or density < MIN_DENSITY:
                problems.append("Weight and dimensions give a physically impossible density")
        product = (brand, mpn) if mpn and len(mpn) >= 3 else None
        products.append(product)
        codes.append(code)
    seen = Counter(product for product in products if product)
    by_code = defaultdict(set)
    for product, code in zip(products, codes):
        if code:
            by_code[code].add(product)
    for index, (product, code) in enumerate(zip(products, codes)):
        if product and seen[product] > 1:
            issues[index].append("Same brand and MPN appear on several rows")
        if code and len(by_code[code]) > 1:
            issues[index].append("Same UPC appears on different products in this file")
    return issues, fixed, status


def main():
    parser = argparse.ArgumentParser(description="Check a supplier product file for UPC, part number, size and weight errors.")
    parser.add_argument("file")
    for field in ALIASES:
        parser.add_argument(f"--{field}", help=f"{field} column name")
    args = parser.parse_args()
    path = Path(args.file)
    frame = read(path)
    columns = detect(list(frame.columns), {field: getattr(args, field) for field in ALIASES})
    print("Columns used:")
    for field in ALIASES:
        print(f"  {field}: {columns.get(field, '(not found)')}")
    issues, fixed, status = check(frame, columns)
    result = frame.copy()
    if "upc" in columns:
        result["UPC fixed"] = fixed
        result["UPC status"] = status
    result["Issues"] = ["; ".join(problems) for problems in issues]
    output = path.with_name(f"{path.stem}.checked.csv")
    result.to_csv(output, index=False, encoding="utf-8-sig")
    counts = Counter(problem for problems in issues for problem in problems)
    print(f"\nRows: {len(frame)}, rows with issues: {sum(1 for problems in issues if problems)}")
    for problem, count in counts.most_common():
        print(f"  {count:6}  {problem}")
    print(f"\nWritten: {output}")


if __name__ == "__main__":
    main()
