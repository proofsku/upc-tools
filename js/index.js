const SCIENTIFIC = /^[0-9]*[.,]?[0-9]+[eE][+-]?[0-9]+$/;
const EXACT_SCIENTIFIC = /^([1-9])[.,]([0-9]+)[eE]\+?([0-9]+)$/;
const SEPARATORS = /[ \u00a0-]/g;
const TEXT_WRAPPER = /^=?["']+|["']+$/g;
function checkDigit(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    sum += Number(body[i]) * ((body.length - i) % 2 === 1 ? 3 : 1);
  }
  return (10 - sum % 10) % 10;
}
function withCheckDigit(body) {
  return body + checkDigit(body);
}
function hasValidCheckDigit(digits) {
  return checkDigit(digits.slice(0, -1)) === Number(digits[digits.length - 1]);
}
function isRepeated(digits) {
  return new Set(digits).size === 1;
}
function isPlaceholder(digits) {
  return digits.length !== 8 && digits.replace(/^0+/, "").length <= 7;
}
function rangeOf(digits) {
  const gtin13 = digits.length === 12 ? "0" + digits : digits.length === 14 && digits[0] === "0" ? digits.slice(1) : digits;
  if (gtin13.length !== 13) {
    return void 0;
  }
  if (gtin13.startsWith("02") || gtin13.startsWith("04") || gtin13[0] === "2") {
    return "restricted";
  }
  if (gtin13.startsWith("05") || gtin13.startsWith("98") || gtin13.startsWith("99")) {
    return "coupon";
  }
  return void 0;
}
function expandUpcE(code) {
  const body = code.slice(1, 7);
  const last = body[5];
  let expanded;
  if (last === "0" || last === "1" || last === "2") {
    expanded = body.slice(0, 2) + last + "0000" + body.slice(2, 5);
  } else if (last === "3") {
    expanded = body.slice(0, 3) + "00000" + body.slice(3, 5);
  } else if (last === "4") {
    expanded = body.slice(0, 4) + "00000" + body[4];
  } else {
    expanded = body.slice(0, 5) + "0000" + last;
  }
  return code[0] + expanded + code[7];
}
const EAN_8_OR_UPC_E = "EAN-8 or UPC-E";
function formatName(digits) {
  if (digits.length === 14 && digits.startsWith("00")) {
    return "UPC-A in 14-digit form";
  }
  if (digits.length === 14 && digits[0] === "0") {
    return "EAN-13 in 14-digit form";
  }
  return { 8: "EAN-8", 12: "UPC-A", 13: "EAN-13", 14: "GTIN-14" }[digits.length] ?? `${digits.length}-digit code`;
}
function withArticle(format) {
  return (format.startsWith("EAN") ? "an " : "a ") + format;
}
function withRange(digits) {
  const range = rangeOf(digits);
  return range ? { range } : {};
}
function analyze(raw) {
  const value = String(raw).trim().replace(TEXT_WRAPPER, "");
  if (value === "") {
    return { kind: "empty" };
  }
  const exact = EXACT_SCIENTIFIC.exec(value);
  const allDigitsShown = exact !== null && exact[2].length === Number(exact[3]);
  if (SCIENTIFIC.test(value) && !allDigitsShown) {
    return { kind: "scientific" };
  }
  const digits = allDigitsShown ? exact[1] + exact[2] : value.replace(/\.0+$/, "").replace(SEPARATORS, "");
  if (!/^[0-9]+$/.test(digits)) {
    return { kind: "not-digits" };
  }
  if (digits.length === 10 || digits.length === 11) {
    const restored = digits.padStart(12, "0");
    if (isRepeated(restored) || isPlaceholder(restored)) {
      return { kind: "placeholder" };
    }
    if (hasValidCheckDigit(restored)) {
      return { kind: "restored", code: restored, ...withRange(restored) };
    }
    return { kind: "bad-length", length: digits.length };
  }
  if (![8, 12, 13, 14].includes(digits.length)) {
    return { kind: "bad-length", length: digits.length };
  }
  if (isRepeated(digits)) {
    return { kind: "repeated" };
  }
  if (isPlaceholder(digits)) {
    return { kind: "placeholder" };
  }
  const upcE = digits.length === 8 && (digits[0] === "0" || digits[0] === "1") && hasValidCheckDigit(expandUpcE(digits));
  if (hasValidCheckDigit(digits)) {
    return { kind: "valid", format: upcE ? EAN_8_OR_UPC_E : formatName(digits), code: digits, ...withRange(digits) };
  }
  if (upcE) {
    return { kind: "valid", format: "UPC-E", code: digits };
  }
  return { kind: "bad-check", format: formatName(digits) };
}
function describe(verdict) {
  switch (verdict.kind) {
    case "empty":
      return "Empty";
    case "scientific":
      return "Scientific notation: Excel has already lost digits, take the code from the original source";
    case "not-digits":
      return "Contains characters other than digits";
    case "repeated":
      return "Not a real code: all digits are the same";
    case "placeholder":
      return "Not a real code: almost all zeros, like a placeholder";
    case "bad-length":
      return verdict.length === 10 || verdict.length === 11 ? `${verdict.length} digits: not a UPC with lost zeros, because the check digit does not match. A digit is missing or wrong, take the code from the original source` : `${verdict.length} digits: a UPC has 12, an EAN 13, a GTIN-14 14 and an EAN-8 or UPC-E 8`;
    case "bad-check":
      return `Wrong check digit for ${withArticle(verdict.format)}. The mistake can be in any digit, so take the code from the original source instead of changing the last digit`;
    case "restored":
      return `Leading zeros were lost. The full UPC is ${verdict.code}${rangeNote(verdict.range)}`;
    case "valid":
      return verdict.format === EAN_8_OR_UPC_E ? `Valid both as an EAN-8 and as a UPC-E. As a UPC-E, its full UPC-A is ${expandUpcE(verdict.code)}` : `Valid ${verdict.format}${rangeNote(verdict.range)}`;
  }
}
function withNote(range) {
  return range ? { note: rangeNote(range) } : {};
}
function rangeNote(range) {
  if (range === "restricted") {
    return ", but in a restricted range (prefix 02, 04 or 2) meant for use inside a store or company. Google Merchant Center does not accept it";
  }
  if (range === "coupon") {
    return ", but in a coupon range (prefix 05, 98 or 99). Google Merchant Center does not accept it";
  }
  return "";
}
const PAD_FORMULA = '=TEXT(A2,"000000000000")';
const CHECK_DIGIT_FORMULA = "=MOD(10-MOD(SUMPRODUCT(MID(B2,{1,3,5,7,9,11},1)*3)+SUMPRODUCT(MID(B2,{2,4,6,8,10},1)*1),10),10)=VALUE(RIGHT(B2,1))";
function toUpc(raw) {
  const verdict = analyze(raw);
  if (verdict.kind === "restored") {
    return { upc: verdict.code, text: "UPC-A that lost its leading zeros", ...withNote(verdict.range) };
  }
  if (verdict.kind !== "valid") {
    return { upc: null, text: describe(verdict) };
  }
  const code = verdict.code;
  if (verdict.format === "UPC-E") {
    return { upc: expandUpcE(code), text: "UPC-E, the short form of this UPC-A" };
  }
  if (verdict.format === EAN_8_OR_UPC_E) {
    return {
      upc: expandUpcE(code),
      text: "Valid both as an EAN-8 and as a UPC-E. An EAN-8 has no UPC-A form. If the package has a UPC-E barcode, its UPC-A is"
    };
  }
  if (code.length === 8) {
    return { upc: null, text: "EAN-8: a short code that has no UPC-A form" };
  }
  if (code.length === 12) {
    return { upc: code, text: "Already a UPC-A", ...withNote(verdict.range) };
  }
  if (code.length === 13) {
    return code[0] === "0" ? { upc: code.slice(1), text: "EAN-13 that starts with 0: the same code as this UPC-A", ...withNote(verdict.range) } : { upc: null, text: "EAN-13 that does not start with 0: it has no UPC-A form" };
  }
  if (code.startsWith("00")) {
    return { upc: code.slice(2), text: "14-digit form of a UPC-A with zeros in front: the same code as this UPC-A", ...withNote(verdict.range) };
  }
  if (code[0] === "0") {
    return { upc: null, text: "14-digit form of an EAN-13 that does not start with 0: it has no UPC-A form" };
  }
  if (code[0] === "9") {
    return { upc: null, text: "GTIN-14 that starts with 9 marks a variable measure item: it has no UPC-A form" };
  }
  if (code[1] === "0") {
    return { upc: null, text: "GTIN-14 of a case or pack, not of a single item. Ask the supplier for the item UPC" };
  }
  return { upc: null, text: "GTIN-14 of a case or pack whose item code is not a UPC-A" };
}
export {
  CHECK_DIGIT_FORMULA,
  PAD_FORMULA,
  analyze,
  checkDigit,
  describe,
  expandUpcE,
  rangeNote,
  toUpc,
  withCheckDigit
};
