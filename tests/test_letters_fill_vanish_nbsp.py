#!/usr/bin/env python3
"""اختبارات وحدة لـ run_is_vanished و paragraph_plain و sanitize_nbsp_xml."""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("letters_fill", ROOT / "server" / "letters_fill.py")
lf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lf)


class LettersFillVanishNbsp(unittest.TestCase):
    def test_run_is_vanished(self):
        self.assertTrue(lf.run_is_vanished('<w:r><w:rPr><w:vanish/></w:rPr><w:t>x</w:t></w:r>'))
        self.assertFalse(lf.run_is_vanished('<w:r><w:rPr><w:vanish w:val="0"/></w:rPr><w:t>x</w:t></w:r>'))
        self.assertFalse(lf.run_is_vanished('<w:r><w:rPr><w:vanish w:val="false"/></w:rPr><w:t>x</w:t></w:r>'))
        self.assertFalse(lf.run_is_vanished('<w:r><w:t>ظاهر</w:t></w:r>'))

    def test_paragraph_plain_skips_vanish(self):
        xml = (
            "<w:body><w:p>"
            '<w:r><w:rPr><w:vanish/></w:rPr><w:t>مخفي</w:t></w:r>'
            '<w:r><w:t>ظاهر</w:t></w:r>'
            "</w:p></w:body>"
        )
        self.assertEqual(lf.paragraph_plain(xml), ["ظاهر"])

    def test_sanitize_nbsp_xml(self):
        xml = '<w:t xml:space="preserve">آ\u00a0مل</w:t>'
        out = lf.sanitize_nbsp_xml(xml)
        self.assertIn("آ مل", out)
        self.assertNotIn("\u00a0", out)


if __name__ == "__main__":
    unittest.main()