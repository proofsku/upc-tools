import json
import unittest
from pathlib import Path

from upc_tools import Conversion, Verdict, analyze, describe, to_upc

CODES = Path(__file__).resolve().parents[2] / "testdata" / "codes.json"


class SharedCodesTest(unittest.TestCase):
    def test_shared_example_codes(self):
        codes = json.loads(CODES.read_text(encoding="utf-8"))
        self.assertTrue(codes)
        for example in codes:
            with self.subTest(input=example["input"]):
                self.assertEqual(analyze(example["input"]), Verdict(**example["verdict"]))
                self.assertEqual(describe(analyze(example["input"])), example["description"])
                self.assertEqual(to_upc(example["input"]), Conversion(**example["conversion"]))


if __name__ == "__main__":
    unittest.main()
