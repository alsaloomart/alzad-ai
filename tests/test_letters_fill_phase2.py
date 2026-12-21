#!/usr/bin/env python3
"""ART/243 — اختبارات خطابات السكرتير (المرحلة الثانية)."""
import importlib.util
import re
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("letters_fill", ROOT / "server" / "letters_fill.py")
lf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lf)

DONOR = ROOT / "letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx"
LETTERHEAD = ROOT / "letters/letterhead.docx"


def base_job(**extra):
    job = {
        "root": str(ROOT),
        "letterheadDoc": "letters/letterhead.docx",
        "donor": str(DONOR.relative_to(ROOT)),
        "replacements": [],
        "labelFills": [],
    }
    job.update(extra)
    return job


def pdf_pages(docx_path):
    out = tempfile.mkdtemp()
    pdf = lf.to_pdf(Path(docx_path), out)
    run = subprocess.run(
        ["pdfinfo", str(pdf)], capture_output=True, text=True, timeout=30
    )
    self_assert = run.returncode == 0
    if not self_assert:
        raise RuntimeError(run.stderr or "pdfinfo_failed")
    for line in run.stdout.splitlines():
        if line.startswith("Pages:"):
            return int(line.split(":")[1].strip())
    raise RuntimeError("pages_missing")


class LettersFillPhase2(unittest.TestCase):
    def test_rent_default_header_has_letterhead_image(self):
        job = base_job(
            letterId="rent",
            source="letters/library/نمذجة/تخفيض رسوم الإيجار.docx",
            replacements=[
                ["إبراهيم الهبدان", "إبراهيم الهبدان"],
                ["شارع الإمام مسلم", "شارع الإمام مسلم"],
            ],
        )
        files, _ = lf.build_filled_files(job)
        hdr = files["word/header2.xml"].decode("utf-8")
        self.assertTrue(lf.header_has_background_image(hdr))
        self.assertIn("image1", files["word/_rels/header2.xml.rels"].decode())

    def test_minutes_logo_table_and_header(self):
        job = base_job(
            letterId="minutes",
            source="letters/library/نمذجة/محضر الإتصال المؤسسي.docx",
            replacements=[[".................", "اجتماع تجريبي"]],
            labelFills=[
                ["التاريخ", "1/1/2026"],
                ["اليوم", "الأحد"],
                ["الوقت", "10:00"],
                ["المكان", "الرياض"],
                ["رقم الاجتماع", "7"],
            ],
        )
        files, _ = lf.build_filled_files(job)
        xml = files["word/document.xml"].decode("utf-8")
        hdr = files["word/header1.xml"].decode("utf-8")
        self.assertIn('cx="666750" cy="666750"', hdr)
        self.assertNotRegex(re.sub(r"<[^>]+>", "", hdr), r"إدارة\s*\.{2,}")
        tbl = re.search(r"<w:tbl>.*?</w:tbl>", xml, re.S).group(0)
        rows = re.findall(r"<w:tr\b.*?</w:tr>", tbl, re.S)
        self.assertGreaterEqual(len(rows), 2)
        header_cells = re.findall(r"<w:tc>.*?</w:tc>", rows[0], re.S)
        value_cells = re.findall(r"<w:tc>.*?</w:tc>", rows[1], re.S)
        labels = ["التاريخ", "اليوم", "الوقت", "المكان", "رقم الاجتماع"]
        values = ["1/1/2026", "الأحد", "10:00", "الرياض", "7"]
        def cell_plain(cell_xml):
            return re.sub(r"<[^>]+>", "", cell_xml)

        for lab, val, hcell, vcell in zip(labels, values, header_cells, value_cells):
            self.assertIn(lab, cell_plain(hcell))
            self.assertIn(val, cell_plain(vcell))
            self.assertNotIn(val, cell_plain(hcell))

    def test_assembly_draft_markers_removed(self):
        job = base_job(
            letterId="assembly",
            source="letters/library/العمومية/رسالة دعوة ( العمومية ).docx",
            replacements=[
                [
                    "[رابط نموذج طلب العضوية الإلكتروني]",
                    "[رابط نموذج طلب العضوية الإلكتروني]",
                ]
            ],
        )
        files, composed = lf.build_filled_files(job)
        text = "\n".join(composed)
        xml = files["word/document.xml"].decode("utf-8")
        self.assertNotRegex(text, r"الصفحة الثانية\s*:")
        self.assertNotRegex(text, r"الصفحة الثالثة\s*:")
        self.assertNotRegex(xml, r"الصفحة الثانية\s*:")
        self.assertNotRegex(xml, r"الصفحة الثالثة\s*:")
        self.assertIn("[رابط نموذج طلب العضوية الإلكتروني]", text)

    def test_sukr_addressee_top_spacing(self):
        job = base_job(
            letterId="sukr",
            source="letters/library/نمذجة/خطاب سكر على دعوة حفل.docx",
            replacements=[
                ["مدير عام جمعية تحفيظ القرآن الكريم ببريدة", "مدير عام"],
                ["ناصر بن أحمد المسعود", "ناصر بن أحمد المسعود"],
            ],
        )
        files, _ = lf.build_filled_files(job)
        xml = files["word/document.xml"].decode("utf-8")
        texts = lf.paragraph_plain(xml)
        addr_i = next(
            i for i, t in enumerate(texts) if "سعادة" in t and "مدير عام" in t
        )
        empty_before = sum(1 for t in texts[:addr_i] if not t.strip())
        self.assertGreaterEqual(empty_before, 2)

    def test_sukr_tafweed_signature_normalized_not_in_table(self):
        taf_job = base_job(
            letterId="tafweed",
            source="letters/library/نمذجة/تفويض.docx",
            replacements=[
                ["مصرف الراجحي", "مصرف الراجحي"],
                ["(6)", "(6)"],
                ["أ.علي بن صالح المحيسن", "أ.علي بن صالح المحيسن"],
                ["عضو مجلس", "عضو مجلس"],
                ["1009713874", "1009713874"],
                ["أ.موسى بن عبد الله اليحيى", "أ.موسى بن عبد الله اليحيى"],
                ["المدير التنفيذي", "المدير التنفيذي"],
                ["1083719227", "1083719227"],
                ["أ.مهند بن سعيد الضبيطي", "أ.مهند بن سعيد الضبيطي"],
                ["مدير الإدارة المالية", "مدير الإدارة المالية"],
                ["1078970611", "1078970611"],
            ],
        )
        files, _ = lf.build_filled_files(taf_job)
        xml = files["word/document.xml"].decode("utf-8")
        for cell in re.findall(r"<w:tc>.*?</w:tc>", xml, re.S):
            if "المدير التنفيذي" not in cell:
                continue
            self.assertNotIn('w:val="left"', cell, "table cell must not be signature-normalized")
            break
        spans = lf.paragraph_spans(xml)
        texts = lf.paragraph_plain(xml)
        sig_para = None
        for i, t in enumerate(texts):
            if "رئيس مجلس الإدارة" in t or (
                "المدير التنفيذي" in t
                and not lf.paragraph_is_in_table(xml, spans[i][0])
                and len(t.strip()) < 80
            ):
                sig_para = xml[spans[i][0] : spans[i][1]]
                plain = t.strip()
                self.assertNotRegex(plain, r" {5,}")
                self.assertIn('w:val="left"', sig_para)
                break
        self.assertIsNotNone(sig_para)

        sukr_job = base_job(
            letterId="sukr",
            source="letters/library/نمذجة/خطاب سكر على دعوة حفل.docx",
            replacements=[
                ["مدير عام جمعية تحفيظ القرآن الكريم ببريدة", "مدير عام"],
                ["ناصر بن أحمد المسعود", "ناصر"],
            ],
        )
        sfiles, _ = lf.build_filled_files(sukr_job)
        sxml = sfiles["word/document.xml"].decode("utf-8")
        spans = lf.paragraph_spans(sxml)
        stexts = lf.paragraph_plain(sxml)
        found = False
        for i, t in enumerate(stexts):
            if "رئيس مجلس الإدارة" not in t:
                continue
            if lf.paragraph_is_in_table(sxml, spans[i][0]):
                continue
            para = sxml[spans[i][0] : spans[i][1]]
            self.assertNotRegex(t.strip(), r" {5,}")
            self.assertIn('w:val="left"', para)
            found = True
        self.assertTrue(found)

    def test_typo_fixes(self):
        cases = [
            (
                "course",
                "letters/library/نمذجة/طلب التكلفة المالية جمعية اسرة.docx",
                [("التمية", False), ("التنمية", True)],
            ),
            (
                "apology",
                "letters/library/نمذجة/إعتذار عن دعم جمعية خير.docx",
                [("تواصكم", False), ("تواصلكم", True)],
            ),
            (
                "tafweed",
                "letters/library/نمذجة/تفويض.docx",
                [("للمفوظين", False), ("للمفوضين", True)],
            ),
        ]
        for _id, src, checks in cases:
            job = base_job(letterId=_id, source=src)
            _, composed = lf.build_filled_files(job)
            text = "\n".join(composed)
            for bad, present in checks:
                if present:
                    self.assertIn(bad, text, _id)
                else:
                    self.assertNotIn(bad, text, _id)

    def test_preserve_font_weight_when_no_override(self):
        xml = (
            "<w:body><w:r><w:rPr><w:rFonts w:cs=\"AL-Mohanad\" w:hint=\"cs\"/><w:rtl/></w:rPr>"
            "<w:t>عادي</w:t></w:r>"
            "<w:r><w:rPr><w:b/><w:rFonts w:cs=\"AL-Mohanad Bold\" w:hint=\"cs\"/></w:rPr>"
            "<w:t>بولد</w:t></w:r></w:body>"
        )
        out = lf.ensure_text_runs_mohanad(xml)
        runs = re.findall(r"<w:r\b.*?</w:r>", out, re.S)
        flags = []
        for run in runs:
            text_m = re.search(r"<w:t[^>]*>(.*?)</w:t>", run, re.S)
            if not text_m:
                continue
            flags.append((text_m.group(1), bool(re.search(r"<w:b/>|<w:b ", run))))
        self.assertEqual(flags, [("عادي", False), ("بولد", True)])

    def test_single_page_exports(self):
        if not shutil.which(lf._soffice_bin()):
            self.skipTest("soffice_missing")
        slices = {
            "support-appliances": [0, 27],
            "support-baskets": [27, 53],
            "support-chicken": [53, 83],
        }
        promo = next(
            p
            for p in (ROOT / "letters/library/تهنئة ترقية").glob("*.docx")
            if p.name != "مستند.docx"
        )
        paths = {
            "support-appliances": "letters/library/شكر دعم/خطاب شكر دعم.docx",
            "visit": "letters/library/دعوة زيارة/خطاب طلب زيارة جمعية الزاد.docx",
            "promotion": str(promo.relative_to(ROOT)),
        }
        with tempfile.TemporaryDirectory() as tmp:
            for letter_id, src in paths.items():
                kw = {"letterId": letter_id, "source": src}
                if letter_id in slices:
                    kw["paragraphs"] = slices[letter_id]
                if letter_id == "visit":
                    kw["replacements"] = [
                        ["." * 31, "بلدية بريدة"],
                    ]
                elif letter_id == "promotion":
                    dots = "." * 31
                    kw["replacements"] = [
                        [dots, "مكرم"],
                        ["المرتبة الثانية عشر", "المرتبة الثانية عشر"],
                    ]
                else:
                    kw["replacements"] = [
                        ["عبد السلام بن صالح الراجحي", "عبد السلام بن صالح الراجحي"],
                        ["برامج الجمعية الخيرية", "برامج الجمعية الخيرية"],
                        ["180", "180"],
                        ["جهازا من الأجهزة الكهربائية", "جهازا من الأجهزة الكهربائية"],
                    ]
                files, _ = lf.build_filled_files(base_job(**kw))
                docx = Path(tmp) / f"{letter_id}.docx"
                lf.write_docx(files, docx)
                pages = pdf_pages(docx)
                self.assertEqual(pages, 1, letter_id)


if __name__ == "__main__":
    unittest.main()