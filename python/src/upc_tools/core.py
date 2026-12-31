import re
from dataclasses import dataclass
from typing import Optional

SCIENTIFIC = re.compile(r"^[0-9]*[.,]?[0-9]+[eE][+-]?[0-9]+$")
SEPARATORS = re.compile("[ \u00a0-]")
EXACT_SCIENTIFIC = re.compile(r"^([1-9])[.,]([0-9]+)[eE]\+?([0-9]+)$")
WHITESPACE = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
TEXT_WRAPPER = re.compile(r"^=?[\"']+|[\"']+$")
FORMATS = {8: "EAN-8", 12: "UPC-A", 13: "EAN-13", 14: "GTIN-14"}
EAN_8_OR_UPC_E = "EAN-8 or UPC-E"
RANGE_NOTES = {
    "restricted": (
        ", but in a restricted range (prefix 02, 04 or 2) meant for use inside a store or company. "
        "Google Merchant Center does not accept it"
    ),
    "coupon": ", but in a coupon range (prefix 05, 98 or 99). Google Merchant Center does not accept it",
}

PAD_FORMULA = '=TEXT(A2,"000000000000")'
CHECK_DIGIT_FORMULA = (
    "=MOD(10-MOD(SUMPRODUCT(MID(B2,{1,3,5,7,9,11},1)*3)"
    "+SUMPRODUCT(MID(B2,{2,4,6,8,10},1)*1),10),10)=VALUE(RIGHT(B2,1))"
)


@dataclass(frozen=True)
class Verdict:
    kind: str
    format: Optional[str] = None
    code: Optional[str] = None
    length: Optional[int] = None
    range: Optional[str] = None


@dataclass(frozen=True)
class Conversion:
    upc: Optional[str]
    text: str
    note: Optional[str] = None


def check_digit(body: str) -> int:
    total = 0
    for i, digit in enumerate(body):
        total += int(digit) * (3 if (len(body) - i) % 2 == 1 else 1)
    return (10 - total % 10) % 10


def with_check_digit(body: str) -> str:
    return body + str(check_digit(body))


def _has_valid_check_digit(digits: str) -> bool:
    return check_digit(digits[:-1]) == int(digits[-1])


def _is_repeated(digits: str) -> bool:
    return len(set(digits)) == 1


def _is_placeholder(digits: str) -> bool:
    return len(digits) != 8 and len(digits.lstrip("0")) <= 7


def _range_of(digits: str) -> Optional[str]:
    if len(digits) == 12:
        gtin13 = "0" + digits
    elif len(digits) == 14 and digits[0] == "0":
        gtin13 = digits[1:]
    else:
        gtin13 = digits
    if len(gtin13) != 13:
        return None
    if gtin13.startswith(("02", "04", "2")):
        return "restricted"
    if gtin13.startswith(("05", "98", "99")):
        return "coupon"
    return None


def range_note(range_: Optional[str]) -> str:
    return RANGE_NOTES.get(range_, "")


def expand_upc_e(code: str) -> str:
    body = code[1:7]
    last = body[5]
    if last in "012":
        expanded = body[0:2] + last + "0000" + body[2:5]
    elif last == "3":
        expanded = body[0:3] + "00000" + body[3:5]
    elif last == "4":
        expanded = body[0:4] + "00000" + body[4]
    else:
        expanded = body[0:5] + "0000" + last
    return code[0] + expanded + code[7]


def _format_name(digits: str) -> str:
    if len(digits) == 14 and digits.startswith("00"):
        return "UPC-A in 14-digit form"
    if len(digits) == 14 and digits[0] == "0":
        return "EAN-13 in 14-digit form"
    return FORMATS.get(len(digits), f"{len(digits)}-digit code")


def _with_article(format_: str) -> str:
    return ("an " if format_.startswith("EAN") else "a ") + format_


def analyze(raw: object) -> Verdict:
    value = TEXT_WRAPPER.sub("", str(raw).strip(WHITESPACE))
    if value == "":
        return Verdict("empty")
    exact = EXACT_SCIENTIFIC.match(value)
    all_digits_shown = exact is not None and len(exact.group(2)) == int(exact.group(3))
    if SCIENTIFIC.match(value) and not all_digits_shown:
        return Verdict("scientific")
    if all_digits_shown:
        digits = exact.group(1) + exact.group(2)
    else:
        digits = SEPARATORS.sub("", re.sub(r"\.0+$", "", value))
    if not re.fullmatch(r"[0-9]+", digits):
        return Verdict("not-digits")
    if len(digits) in (10, 11):
        restored = digits.zfill(12)
        if _is_repeated(restored) or _is_placeholder(restored):
            return Verdict("placeholder")
        if _has_valid_check_digit(restored):
            return Verdict("restored", code=restored, range=_range_of(restored))
        return Verdict("bad-length", length=len(digits))
    if len(digits) not in (8, 12, 13, 14):
        return Verdict("bad-length", length=len(digits))
    if _is_repeated(digits):
        return Verdict("repeated")
    if _is_placeholder(digits):
        return Verdict("placeholder")
    upc_e = len(digits) == 8 and digits[0] in "01" and _has_valid_check_digit(expand_upc_e(digits))
    if _has_valid_check_digit(digits):
        return Verdict(
            "valid",
            format=EAN_8_OR_UPC_E if upc_e else _format_name(digits),
            code=digits,
            range=_range_of(digits),
        )
    if upc_e:
        return Verdict("valid", format="UPC-E", code=digits)
    return Verdict("bad-check", format=_format_name(digits))


def describe(verdict: Verdict) -> str:
    kind = verdict.kind
    if kind == "empty":
        return "Empty"
    if kind == "scientific":
        return "Scientific notation: Excel has already lost digits, take the code from the original source"
    if kind == "not-digits":
        return "Contains characters other than digits"
    if kind == "repeated":
        return "Not a real code: all digits are the same"
    if kind == "placeholder":
        return "Not a real code: almost all zeros, like a placeholder"
    if kind == "bad-length":
        if verdict.length in (10, 11):
            return (
                f"{verdict.length} digits: not a UPC with lost zeros, because the check digit does not match. "
                "A digit is missing or wrong, take the code from the original source"
            )
        return (
            f"{verdict.length} digits: a UPC has 12, an EAN 13, a GTIN-14 14 "
            "and an EAN-8 or UPC-E 8"
        )
    if kind == "bad-check":
        return (
            f"Wrong check digit for {_with_article(verdict.format)}. The mistake can be in any digit, "
            "so take the code from the original source instead of changing the last digit"
        )
    if kind == "restored":
        return f"Leading zeros were lost. The full UPC is {verdict.code}{range_note(verdict.range)}"
    if verdict.format == EAN_8_OR_UPC_E:
        return (
            "Valid both as an EAN-8 and as a UPC-E. "
            f"As a UPC-E, its full UPC-A is {expand_upc_e(verdict.code)}"
        )
    return f"Valid {verdict.format}{range_note(verdict.range)}"


def to_upc(raw: object) -> Conversion:
    verdict = analyze(raw)
    note = range_note(verdict.range) or None
    if verdict.kind == "restored":
        return Conversion(verdict.code, "UPC-A that lost its leading zeros", note)
    if verdict.kind != "valid":
        return Conversion(None, describe(verdict))
    code = verdict.code
    if verdict.format == "UPC-E":
        return Conversion(expand_upc_e(code), "UPC-E, the short form of this UPC-A")
    if verdict.format == EAN_8_OR_UPC_E:
        return Conversion(
            expand_upc_e(code),
            "Valid both as an EAN-8 and as a UPC-E. An EAN-8 has no UPC-A form. "
            "If the package has a UPC-E barcode, its UPC-A is",
        )
    if len(code) == 8:
        return Conversion(None, "EAN-8: a short code that has no UPC-A form")
    if len(code) == 12:
        return Conversion(code, "Already a UPC-A", note)
    if len(code) == 13:
        if code[0] == "0":
            return Conversion(code[1:], "EAN-13 that starts with 0: the same code as this UPC-A", note)
        return Conversion(None, "EAN-13 that does not start with 0: it has no UPC-A form")
    if code.startswith("00"):
        return Conversion(code[2:], "14-digit form of a UPC-A with zeros in front: the same code as this UPC-A", note)
    if code[0] == "0":
        return Conversion(None, "14-digit form of an EAN-13 that does not start with 0: it has no UPC-A form")
    if code[0] == "9":
        return Conversion(None, "GTIN-14 that starts with 9 marks a variable measure item: it has no UPC-A form")
    if code[1] == "0":
        return Conversion(None, "GTIN-14 of a case or pack, not of a single item. Ask the supplier for the item UPC")
    return Conversion(None, "GTIN-14 of a case or pack whose item code is not a UPC-A")
