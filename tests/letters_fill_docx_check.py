#!/usr/bin/env python3
"""تحليل document.xml لاختبارات letters-fill-phase1."""
import json
import re
import sys
import xml.etree.ElementTree as ET

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W = f"{{{W_NS}}}"


def paragraph_chunks(xml):
    chunks = []
    i = 0
    while True:
        j = xml.find("<w:p", i)
        if j < 0:
            break
        gt = xml.find(">", j)
        if gt < 0:
            break
        if xml[gt - 1] == "/":
            chunks.append(xml[j : gt + 1])
            i = gt + 1
            continue
        end = xml.find("</w:p>", gt)
        if end < 0:
            break
        chunks.append(xml[j : end + len("</w:p>")])
        i = end + len("</w:p>")
    return chunks


def plain(para):
    return re.sub(r"<[^>]+>", "", para).replace("&amp;", "&")


def has_first_line(para):
    return bool(re.search(r'<w:ind\b[^>]*\bw:firstLine="', para))


def check_body_edit(spec):
    xml = spec["xml"]
    needle = spec["needle"]
    if re.search(r"<w:p\b[^>]*/>", xml):
        raise SystemExit("self_closing_paragraph")
    root = ET.fromstring(xml.encode("utf-8"))
    found_para = False
    for p in root.iter(W + "p"):
        texts = "".join((t.text or "") for t in p.iter(W + "t"))
        if needle not in texts:
            continue
        found_para = True
        for r in p.iter(W + "r"):
            run_text = "".join((t.text or "") for t in r.iter(W + "t"))
            if needle not in run_text:
                continue
            fonts = r.find(f".//{W}rFonts")
            if fonts is None:
                raise SystemExit("edited_run_without_rfonts")
            joined = "".join(fonts.attrib.values()) + " ".join(fonts.attrib.keys())
            if "Mohanad" not in joined and "mohanad" not in joined:
                raise SystemExit("edited_run_not_mohanad")
    if not found_para:
        raise SystemExit("needle_not_in_paragraph")


def check_all_runs_mohanad(spec):
    xml = spec["xml"]
    ET.fromstring(xml.encode("utf-8"))
    for match in re.finditer(r"<w:r\b[^>]*>.*?</w:r>", xml, re.S):
        run = match.group(0)
        texts = "".join(html_unescape(m) for m in re.findall(r"<w:t[^>]*>(.*?)</w:t>", run, re.S))
        if not texts.strip():
            continue
        fonts_m = re.search(r"<w:rFonts\b([^>]*)/>", run)
        if not fonts_m:
            raise SystemExit("text_run_without_rfonts")
        blob = fonts_m.group(1)
        if "mohanad" not in blob.lower():
            raise SystemExit("text_run_not_mohanad")


def html_unescape(s):
    return s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")


def check_visit_indent(spec):
    xml = spec["xml"]
    chunks = paragraph_chunks(xml)
    addressee_ok = False
    body_ok = False
    for para, text in zip(chunks, [plain(p) for p in chunks]):
        if "السادة/" in text or "سلمهم الله" in text:
            if re.search(r'w:firstLine="360"', para):
                raise SystemExit("addressee_has_first_line_360")
            addressee_ok = True
        if "نأمل أن يكون هذا العام" in text:
            if not re.search(r'w:firstLine="360"', para):
                raise SystemExit("visit_body_missing_first_line_360")
            body_ok = True
    if not addressee_ok or not body_ok:
        raise SystemExit("visit_paragraphs_not_found")


def check_indent_rules(spec):
    xml = spec["xml"]
    chunks = paragraph_chunks(xml)
    texts = [plain(p) for p in chunks]
    greetings = ("السلام عليكم", "وبعد")
    sig = "المدير التنفيذي"
    body_hit = False
    for para, text in zip(chunks, texts):
        s = text.strip()
        if not s:
            if has_first_line(para):
                raise SystemExit("empty_paragraph_has_first_line")
            continue
        if s.startswith(greetings) or sig in s:
            if has_first_line(para):
                raise SystemExit("excluded_paragraph_has_first_line")
            continue
        if "يسر جمعية" in s or "جمعية الزاد" in s and len(s) > 40:
            if not has_first_line(para):
                raise SystemExit("body_paragraph_missing_first_line")
            body_hit = True
    if not body_hit:
        raise SystemExit("no_body_paragraph_checked")


def main():
    spec = json.load(sys.stdin)
    mode = spec.get("mode")
    if mode == "body_edit":
        check_body_edit(spec)
    elif mode == "indent_rules":
        check_indent_rules(spec)
    elif mode == "all_runs_mohanad":
        check_all_runs_mohanad(spec)
    elif mode == "visit_indent":
        check_visit_indent(spec)
    else:
        raise SystemExit("unknown_mode")


if __name__ == "__main__":
    try:
        main()
    except SystemExit as e:
        if str(e):
            sys.stderr.write(str(e))
        raise