import unittest

from upc_tools import (
    Verdict,
    analyze,
    check_digit,
    describe,
    expand_upc_e,
    to_upc,
    with_check_digit,
)


class CoreTest(unittest.TestCase):
    def test_check_digit_of_a_upc_a_body(self):
        self.assertEqual(check_digit("03600029145"), 2)
        self.assertEqual(with_check_digit("03600029145"), "036000291452")

    def test_valid_codes_of_every_length(self):
        self.assertEqual(analyze("036000291452"), Verdict("valid", format="UPC-A", code="036000291452"))
        self.assertEqual(analyze("4006381333931"), Verdict("valid", format="EAN-13", code="4006381333931"))
        self.assertEqual(analyze("96385074"), Verdict("valid", format="EAN-8", code="96385074"))
        self.assertEqual(analyze("10036000291459"), Verdict("valid", format="GTIN-14", code="10036000291459"))

    def test_lost_leading_zeros_are_restored(self):
        self.assertEqual(analyze("36000291452"), Verdict("restored", code="036000291452"))
        self.assertEqual(analyze(36000291452), Verdict("restored", code="036000291452"))
        self.assertEqual(analyze(36000291452.0), Verdict("restored", code="036000291452"))
        self.assertEqual(
            describe(analyze("36000291452")), "Leading zeros were lost. The full UPC is 036000291452"
        )

    def test_scientific_notation_cannot_be_repaired(self):
        self.assertEqual(analyze("3.60003E+10"), Verdict("scientific"))

    def test_wrong_check_digit_does_not_suggest_a_code(self):
        self.assertEqual(analyze("036000291453"), Verdict("bad-check", format="UPC-A"))
        self.assertNotIn("036000291452", describe(analyze("036000291453")))
        self.assertTrue(describe(analyze("4006381333932")).startswith("Wrong check digit for an EAN-13"))
        self.assertNotIn("036000291452", describe(analyze("03600029145")))

    def test_placeholder_codes_are_not_real(self):
        self.assertEqual(analyze("000000000017"), Verdict("placeholder"))
        self.assertEqual(analyze("0000000017"), Verdict("placeholder"))

    def test_restricted_and_coupon_ranges_are_flagged(self):
        self.assertEqual(
            analyze("212345678909"),
            Verdict("valid", format="UPC-A", code="212345678909", range="restricted"),
        )
        self.assertEqual(analyze("512345678900").range, "coupon")
        self.assertIn("Google Merchant Center does not accept it", describe(analyze("212345678909")))

    def test_scientific_notation_with_every_digit_is_read(self):
        self.assertEqual(analyze("3.6000291452E+10"), Verdict("restored", code="036000291452"))
        self.assertEqual(analyze("3,6000291452E+10").code, "036000291452")
        self.assertEqual(analyze("3.60003E+10"), Verdict("scientific"))

    def test_decimal_comma_and_non_breaking_space(self):
        self.assertEqual(analyze("1,23457E+11"), Verdict("scientific"))
        self.assertEqual(analyze("036000\u00a0291452").code, "036000291452")

    def test_junk_values(self):
        self.assertEqual(analyze(""), Verdict("empty"))
        self.assertEqual(analyze("000000000000"), Verdict("repeated"))
        self.assertEqual(analyze("ABC123"), Verdict("not-digits"))
        self.assertEqual(analyze("12345"), Verdict("bad-length", length=5))

    def test_excel_text_wrappers_and_spaces_are_ignored(self):
        expected = Verdict("valid", format="UPC-A", code="036000291452")
        self.assertEqual(analyze('="036000291452"'), expected)
        self.assertEqual(analyze("'036000291452"), expected)
        self.assertEqual(analyze("0 36000 29145 2"), expected)

    def test_upc_e_expands_to_upc_a(self):
        self.assertEqual(expand_upc_e("04252614"), "042100005264")
        self.assertEqual(to_upc("04252614").upc, "042100005264")

    def test_gtin_and_ean_to_upc(self):
        self.assertEqual(to_upc("0036000291452").upc, "036000291452")
        self.assertEqual(to_upc("00036000291452").upc, "036000291452")
        self.assertIsNone(to_upc("4006381333931").upc)
        self.assertIsNone(to_upc("10036000291459").upc)
        self.assertNotIn("036000291452", to_upc("10036000291459").text)
        self.assertEqual(to_upc("36000291452").upc, "036000291452")
        self.assertEqual(analyze("00036000291452").format, "UPC-A in 14-digit form")


if __name__ == "__main__":
    unittest.main()
