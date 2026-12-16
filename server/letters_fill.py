#!/usr/bin/env python3
"""يملأ خطابًا من ملف المكتبة الأصلي: يستبدل نصوص الحقول داخل عقد w:t فقط،
ويُبقي بقية ملف وورد كما هي. يضيف خلفية الورق الرسمي عند الطلب دون تحريك الفقرات.
"""
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

W_T = re.compile(r"<w:t(\s[^>]*)?>(.*?)</w:t>", re.DOTALL)
HEADER_NAMES = ("word/header1.xml", "word/header2.xml", "word/header3.xml")


def esc(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def paragraph_spans(xml):
    spans = []
    i = 0
    n = len(xml)
    while True:
        j = xml.find("<w:p", i)
        if j < 0:
            break
        nxt = xml[j + 4 : j + 5]
        if nxt not in (" ", ">", "/"):
            i = j + 4
            continue
        gt = xml.find(">", j)
        if gt < 0:
            break
        if xml[gt - 1] == "/":
            spans.append((j, gt + 1))
            i = gt + 1
            continue
        end = xml.find("</w:p>", gt)
        if end < 0:
            break
        spans.append((j, end + len("</w:p>")))
        i = end + len("</w:p>")
    return spans


def slice_paragraphs(xml, start, end):
    if start is None:
        return xml
    spans = paragraph_spans(xml)
    if end > len(spans) or start < 0 or start >= end:
        raise SystemExit(f"paragraph_range {start}:{end} of {len(spans)}")
    drop = set(range(len(spans))) - set(range(start, end))
    if not drop:
        return xml
    parts = []
    cursor = 0
    for idx in sorted(drop):
        a, b = spans[idx]
        parts.append(xml[cursor:a])
        cursor = b
    parts.append(xml[cursor:])
    return "".join(parts)


def apply_replacements(xml, pairs):
    matches = list(W_T.finditer(xml))
    texts = [html.unescape(m.group(2)) for m in matches]
    jobs = []
    full = "".join(texts)
    for find, value in pairs:
        idx = full.find(find)
        if idx < 0:
            raise SystemExit("missing_text")
        if full.find(find, idx + 1) >= 0:
            raise SystemExit("ambiguous_text")
        jobs.append((idx, idx + len(find), value))
    jobs.sort()
    for i in range(1, len(jobs)):
        if jobs[i][0] < jobs[i - 1][1]:
            raise SystemExit("overlap_text")
    for start, end, value in sorted(jobs, key=lambda j: -j[0]):
        pos = 0
        spans = []
        for text in texts:
            spans.append((pos, pos + len(text)))
            pos += len(text)
        inserted = False
        for i, (a, b) in enumerate(spans):
            if b <= start or a >= end:
                continue
            text = texts[i]
            prefix = text[: max(0, start - a)]
            suffix = text[max(0, end - a) :]
            texts[i] = (prefix + value + suffix) if not inserted else suffix
            inserted = True
        if not inserted:
            raise SystemExit("span_miss")
    out = []
    last = 0
    for match, text in zip(matches, texts):
        out.append(xml[last : match.start()])
        attrs = match.group(1) or ""
        if text[:1].isspace() or text[-1:].isspace():
            if "xml:space" not in attrs:
                attrs += ' xml:space="preserve"'
        out.append(f"<w:t{attrs}>{esc(text)}</w:t>")
        last = match.end()
    out.append(xml[last:])
    return "".join(out)


def graft_letterhead(files, donor, image):
    with zipfile.ZipFile(donor) as z:
        for name in HEADER_NAMES:
            files[name] = z.read(name)
            rel = f"word/_rels/{Path(name).name}.rels"
            files[rel] = z.read(rel)
    files["word/media/image1.jpeg"] = image
    ct = files["[Content_Types].xml"].decode("utf-8")
    if 'Extension="jpeg"' not in ct and 'Extension="jpg"' not in ct:
        ct = ct.replace(
            "<Types ",
            '<Types ',
            1,
        )
        needle = 'xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        ct = ct.replace(needle, needle + '<Default Extension="jpeg" ContentType="image/jpeg"/>', 1)
    for name in HEADER_NAMES:
        part = "/" + name
        if part not in ct:
            ct = ct.replace(
                "</Types>",
                f'<Override PartName="{part}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>',
                1,
            )
    files["[Content_Types].xml"] = ct.encode("utf-8")
    rels = files["word/_rels/document.xml.rels"].decode("utf-8")
    used = set(re.findall(r'Id="(rId\d+)"', rels))
    n = 1
    ids = []
    for _ in HEADER_NAMES:
        while f"rId{n}" in used:
            n += 1
        rid = f"rId{n}"
        used.add(rid)
        ids.append(rid)
        n += 1
    targets = ["header1.xml", "header2.xml", "header3.xml"]
    # even ثم الافتراضي ثم الصفحة الأولى، كما في خطابات الورق الرسمي
    kinds = ["even", "default", "first"]
    block = ""
    refs = ""
    for rid, target, kind in zip(ids, targets, kinds):
        block += (
            f'<Relationship Id="{rid}" '
            f'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" '
            f'Target="{target}"/>'
        )
        refs += f'<w:headerReference w:type="{kind}" r:id="{rid}"/>'
    rels = rels.replace("</Relationships>", block + "</Relationships>", 1)
    files["word/_rels/document.xml.rels"] = rels.encode("utf-8")
    xml = files["word/document.xml"].decode("utf-8")
    if "xmlns:r=" not in xml:
        xml = xml.replace("<w:document ", '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ', 1)
    xml2, nsub = re.subn(r"(<w:sectPr\b[^>]*>)", r"\1" + refs, xml, count=1)
    if nsub != 1:
        raise SystemExit("no_sect")
    files["word/document.xml"] = xml2.encode("utf-8")


def write_docx(files, dest):
    order = ["[Content_Types].xml"] + [n for n in files if n != "[Content_Types].xml"]
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for name in order:
            z.writestr(name, files[name])


def to_pdf(docx, outdir):
    profile = Path(outdir) / "lo-profile"
    profile.mkdir(parents=True, exist_ok=True)
    cmd = [
        "soffice",
        "--headless",
        "--norestore",
        "--nolockcheck",
        "--nologo",
        f"-env:UserInstallation=file://{profile}",
        "--convert-to",
        "pdf",
        "--outdir",
        str(outdir),
        str(docx),
    ]
    run = subprocess.run(cmd, capture_output=True, timeout=180)
    if run.returncode != 0:
        sys.stderr.write(run.stderr.decode("utf-8", "replace")[-2000:])
        raise SystemExit("pdf_failed")
    pdfs = list(Path(outdir).glob("*.pdf"))
    if len(pdfs) != 1:
        raise SystemExit("pdf_missing")
    return pdfs[0]


def fill_blank_after(xml, label, value):
    """يضع القيمة في الفقرة الفارغة التي تلي عنوان الخانة، دون تغيير كلمة العنوان."""
    idx = xml.find(label)
    if idx < 0 or xml.find(label, idx + len(label)) >= 0:
        raise SystemExit("missing_label")
    end_p = xml.find("</w:p>", idx)
    if end_p < 0:
        raise SystemExit("missing_label")
    start = xml.find("<w:p", end_p)
    end = xml.find("</w:p>", start)
    if start < 0 or end < 0 or "<w:t" in xml[start:end]:
        raise SystemExit("label_not_blank")
    insert = f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{esc(value)}</w:t></w:r>'
    return xml[:end] + insert + xml[end:]


def force_a4_page(xml):
    def repl(match):
        tag = match.group(0)
        tag = re.sub(r'\bw:w="[^"]*"', 'w:w="11906"', tag)
        tag = re.sub(r'\bw:h="[^"]*"', 'w:h="16838"', tag)
        return tag
    return re.sub(r"<w:pgSz\b[^>]*/>", repl, xml)


def fit_official_a4(files, image):
    """الصفحة A4، وصورة الورق الرسمي تملؤها. نسبة الصورة أصلاً نسبة A4، فالتكبير منتظم."""
    xml = files["word/document.xml"].decode("utf-8")
    files["word/document.xml"] = force_a4_page(xml).encode("utf-8")
    for name in list(files):
        if not (name.startswith("word/header") and name.endswith(".xml")):
            continue
        text = files[name].decode("utf-8")
        text = re.sub(
            r"width:\d+(?:\.\d+)?pt;height:\d+(?:\.\d+)?pt",
            "width:595.2pt;height:841.9pt",
            text,
        )
        files[name] = text.encode("utf-8")
    for name in list(files):
        if name.startswith("word/_rels/header") and name.endswith(".rels"):
            rel = files[name].decode("utf-8")
            rel = re.sub(r'Target="media/image1\.[A-Za-z0-9]+"', 'Target="media/image1.jpg"', rel)
            files[name] = rel.encode("utf-8")
    for name in list(files):
        if name.startswith("word/media/image"):
            del files[name]
    files["word/media/image1.jpg"] = image
    ct = files["[Content_Types].xml"].decode("utf-8")
    if 'Extension="jpg"' not in ct:
        needle = 'xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        ct = ct.replace(needle, needle + '<Default Extension="jpg" ContentType="image/jpeg"/>', 1)
    files["[Content_Types].xml"] = ct.encode("utf-8")


def to_png(pdf, dest):
    # الصفحة الأولى هي الخطاب. بعض ملفات الأصل فيها صفحة تالية فارغة فيها الترويسة فقط.
    folder = dest.parent / "pages"
    folder.mkdir(parents=True, exist_ok=True)
    run = subprocess.run(
        ["pdftoppm", "-png", "-r", "130", "-f", "1", "-l", "1", str(pdf), str(folder / "page")],
        capture_output=True,
        timeout=120,
    )
    if run.returncode != 0:
        raise SystemExit("png_failed")
    pages = sorted(folder.glob("page-*.png"))
    if not pages:
        raise SystemExit("png_missing")
    shutil.copyfile(pages[0], dest)


def main():
    job = json.load(sys.stdin)
    root = Path(job["root"]).resolve()
    source = (root / job["source"]).resolve()
    if root not in source.parents and source != root:
        raise SystemExit("bad_source")
    with zipfile.ZipFile(source) as z:
        files = {i.filename: z.read(i.filename) for i in z.infolist() if not i.is_dir()}
    xml = files["word/document.xml"].decode("utf-8")
    rng = job.get("paragraphs")
    if rng:
        xml = slice_paragraphs(xml, int(rng[0]), int(rng[1]))
    xml = apply_replacements(xml, job.get("replacements") or [])
    for label, value in job.get("labelFills") or []:
        xml = fill_blank_after(xml, label, value)
    files["word/document.xml"] = xml.encode("utf-8")
    image_doc = (root / job["letterheadDoc"]).resolve()
    with zipfile.ZipFile(image_doc) as z:
        image = z.read("word/media/image1.jpg")
    if not any(name.startswith("word/header") and name.endswith(".xml") for name in files):
        donor = (root / job["donor"]).resolve()
        graft_letterhead(files, donor, image)
    # الورق الرسمي المرسل صفحته Letter، وصورته 1080×1527 بنسبة A4. المخرجات صفحة A4 والصورة تملؤها بتكبير منتظم.
    fit_official_a4(files, image)
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    docx = out / "letter.docx"
    write_docx(files, docx)
    result = {"docx": str(docx)}
    formats = set(job.get("formats") or ["docx"])
    if "pdf" in formats or "png" in formats:
        pdf = to_pdf(docx, out)
        result["pdf"] = str(pdf)
        if "png" in formats:
            png = out / "preview.png"
            to_png(pdf, png)
            result["png"] = str(png)
    json.dump(result, sys.stdout)


if __name__ == "__main__":
    try:
        main()
    except SystemExit as e:
        if str(e):
            sys.stderr.write(str(e))
        raise
