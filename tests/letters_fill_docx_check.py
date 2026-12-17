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
    else:
        raise SystemExit("unknown_mode")


if __name__ == "__main__":
    try:
        main()
    except SystemExit as e:
        if str(e):
            sys.stderr.write(str(e))
        raise