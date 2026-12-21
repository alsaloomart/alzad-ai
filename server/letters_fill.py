#!/usr/bin/env python3
"""يملأ خطابًا من ملف المكتبة الأصلي: يستبدل نصوص الحقول داخل عقد w:t فقط،
ويُبقي بقية ملف وورد كما هي. يضيف خلفية الورق الرسمي عند الطلب دون تحريك الفقرات.
"""
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

W_T = re.compile(r"<w:t(\s[^>]*)?>(.*?)</w:t>", re.DOTALL)
W_R = re.compile(r"<w:r\b.*?</w:r>", re.DOTALL)
W_VANISH = re.compile(r"<w:vanish\b([^>]*)>", re.I)
HEADER_NAMES = ("word/header1.xml", "word/header2.xml", "word/header3.xml")
_XML_INVALID = re.compile(r"[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]")


def esc(text):
    s = _XML_INVALID.sub("", str(text))
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


OFFICIAL_FACE = "AL-Mohanad Bold"
RFONTS_BOLD = (
    f'<w:rFonts w:ascii="{OFFICIAL_FACE}" w:hAnsi="{OFFICIAL_FACE}" '
    f'w:cs="{OFFICIAL_FACE}" w:eastAsia="{OFFICIAL_FACE}" w:hint="cs"/>'
)


def mohanad_text_run(text):
    """فقرة نصّية جديدة بخط المهند بولد كما في خطابات السكرتير الرسمية."""
    rpr = f"<w:rPr>{RFONTS_BOLD}<w:b/><w:bCs/><w:rtl/></w:rPr>"
    return f"<w:r>{rpr}<w:t xml:space=\"preserve\">{esc(text)}</w:t></w:r>"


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


def _soffice_bin():
    return os.environ.get("ZAD_SOFFICE", "soffice")


def to_pdf(docx, outdir):
    profile = Path(outdir) / "lo-profile"
    profile.mkdir(parents=True, exist_ok=True)
    cmd = [
        _soffice_bin(),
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


def text_run_for_fill(value):
    """تشغيلة نص للتعبئة دون فرض خط أو بولد؛ يحافظ على تنسيق القالب الأصلي."""
    return f'<w:r><w:t xml:space="preserve">{esc(value)}</w:t></w:r>'


def _label_text_match(text, label):
    plain = html.unescape(text).rstrip(" \u00a0\u200f\u200e")
    return plain == label or plain.startswith(label)


def find_label_wt(xml, label):
    hits = [m for m in W_T.finditer(xml) if _label_text_match(m.group(2), label)]
    if len(hits) != 1:
        return None
    return hits[0]


def fill_blank_after_table(xml, label, value):
    hit = find_label_wt(xml, label)
    if hit is None:
        raise SystemExit("missing_label")
    idx = hit.start()
    tr_start = xml.rfind("<w:tr", 0, idx)
    if tr_start < 0:
        raise SystemExit("missing_label")
    tr_end = xml.find("</w:tr>", idx)
    if tr_end < 0:
        raise SystemExit("missing_label")
    tr_end += len("</w:tr>")
    row_xml = xml[tr_start:tr_end]
    cells = list(re.finditer(r"<w:tc>.*?</w:tc>", row_xml, re.S))
    col_idx = None
    for i, cell in enumerate(cells):
        if any(_label_text_match(m.group(2), label) for m in W_T.finditer(cell.group(0))):
            col_idx = i
            break
    if col_idx is None:
        raise SystemExit("missing_label")
    nxt_tr = xml.find("<w:tr", tr_end)
    if nxt_tr < 0:
        raise SystemExit("missing_label")
    nxt_end = xml.find("</w:tr>", nxt_tr) + len("</w:tr>")
    nrow = xml[nxt_tr:nxt_end]
    ncells = list(re.finditer(r"<w:tc>.*?</w:tc>", nrow, re.S))
    if col_idx >= len(ncells):
        raise SystemExit("missing_label")
    target = ncells[col_idx]
    cell = target.group(0)
    new_cell = insert_value_in_table_cell(cell, value)
    new_row = nrow[: target.start()] + new_cell + nrow[target.end() :]
    return xml[:nxt_tr] + new_row + xml[nxt_end:]


def insert_value_in_table_cell(cell, value):
    insert = text_run_for_fill(value)
    if not W_T.search(cell):
        at = cell.rfind("</w:p>")
        if at >= 0:
            return cell[:at] + insert + cell[at:]
        at = cell.rfind("</w:tc>")
        if at < 0:
            return cell
        return cell[:at] + f"<w:p>{insert}</w:p>" + cell[at:]
    matches = list(W_T.finditer(cell))
    out = []
    last = 0
    for i, match in enumerate(matches):
        out.append(cell[last : match.start()])
        attrs = match.group(1) or ""
        text = html.unescape(match.group(2))
        if i == 0:
            text = value
        else:
            text = ""
        if text[:1].isspace() or text[-1:].isspace():
            if "xml:space" not in attrs:
                attrs += ' xml:space="preserve"'
        out.append(f"<w:t{attrs}>{esc(text)}</w:t>")
        last = match.end()
    out.append(cell[last:])
    return "".join(out)


def fill_blank_after(xml, label, value):
    """يضع القيمة بعد عنوان الخانة: صف الجدول تحت الرأس الأحمر، أو الفقرة الفارغة التالية."""
    if not str(value).strip():
        return xml
    hit = find_label_wt(xml, label)
    if hit is None:
        raise SystemExit("missing_label")
    idx = hit.start()
    tc_start = xml.rfind("<w:tc>", 0, idx)
    tbl_start = xml.rfind("<w:tbl>", 0, idx)
    if tc_start >= 0 and tbl_start >= 0 and tbl_start < tc_start:
        return fill_blank_after_table(xml, label, value)
    insert = text_run_for_fill(value)
    end_p = xml.find("</w:p>", idx)
    if end_p < 0:
        raise SystemExit("missing_label")
    start = xml.find("<w:p", end_p)
    end = xml.find("</w:p>", start) if start >= 0 else -1
    if start >= 0 and end >= 0 and "<w:t" not in xml[start:end]:
        return xml[:end] + insert + xml[end:]
    t_end = xml.find("</w:t>", idx)
    if t_end < 0:
        raise SystemExit("missing_label")
    t_end += len("</w:t>")
    spacer = text_run_for_fill(" ")
    return xml[:t_end] + spacer + insert + xml[t_end:]


WHITE_SHD = re.compile(
    r'<w:shd\b[^>]*\bw:fill="(?:FFFFFF|ffffff)"[^>]*/>',
    re.I,
)


def strip_white_shading(xml):
    return WHITE_SHD.sub("", xml)


def force_a4_page(xml):
    def repl(match):
        tag = match.group(0)
        tag = re.sub(r'\bw:w="[^"]*"', 'w:w="11906"', tag)
        tag = re.sub(r'\bw:h="[^"]*"', 'w:h="16838"', tag)
        return tag
    return re.sub(r"<w:pgSz\b[^>]*/>", repl, xml)


FULLPAGE_HEADER_VML = re.compile(
    r"width:59[0-9](?:\.\d+)?pt;height:84[0-9](?:\.\d+)?pt",
    re.I,
)


def header_has_background_image(xml):
    return bool(re.search(r"v:imagedata|a:blip", xml, re.I))


def is_fullpage_header(text):
    if FULLPAGE_HEADER_VML.search(text):
        return True
    for cx, cy in re.findall(r'cx="(\d+)" cy="(\d+)"', text):
        if int(cx) > 5_000_000 and int(cy) > 7_000_000:
            return True
    if header_has_background_image(text) and not re.search(r'cx="[0-9]{5,7}" cy="[0-9]{5,7}"', text):
        return True
    return False


def fit_official_a4(files, image):
    """الصفحة A4، وصورة الورق الرسمي تملؤها. نكبّر خلفية الصفحة الكاملة فقط دون لمس شعار صغير."""
    xml = files["word/document.xml"].decode("utf-8")
    files["word/document.xml"] = force_a4_page(xml).encode("utf-8")
    for name in list(files):
        if not (name.startswith("word/header") and name.endswith(".xml")):
            continue
        text = files[name].decode("utf-8")
        if is_fullpage_header(text):
            text = FULLPAGE_HEADER_VML.sub("width:595.2pt;height:841.9pt", text)
        files[name] = text.encode("utf-8")
    fullpage_headers = {
        name
        for name in files
        if name.startswith("word/header") and name.endswith(".xml")
        and is_fullpage_header(files[name].decode("utf-8"))
    }
    if fullpage_headers:
        for hdr in fullpage_headers:
            rel_name = f"word/_rels/{Path(hdr).name}.rels"
            if rel_name not in files:
                continue
            rel = files[rel_name].decode("utf-8")
            rel = re.sub(
                r'Target="media/image1\.[A-Za-z0-9]+"', 'Target="media/image1.jpg"', rel
            )
            files[rel_name] = rel.encode("utf-8")
        for name in list(files):
            if name.startswith("word/media/image1."):
                del files[name]
        files["word/media/image1.jpg"] = image
        ct = files["[Content_Types].xml"].decode("utf-8")
        if 'Extension="jpg"' not in ct:
            needle = 'xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            ct = ct.replace(
                needle, needle + '<Default Extension="jpg" ContentType="image/jpeg"/>', 1
            )
        files["[Content_Types].xml"] = ct.encode("utf-8")


def run_is_vanished(run_xml):
    match = W_VANISH.search(run_xml)
    if not match:
        return False
    val = re.search(r'\bw:val="([^"]*)"', match.group(1), re.I)
    if val and val.group(1).lower() in ("0", "false"):
        return False
    return True


def visible_text_nodes(para):
    runs = list(W_R.finditer(para))
    if runs:
        for run_m in runs:
            if run_is_vanished(run_m.group(0)):
                continue
            yield from W_T.finditer(run_m.group(0))
    else:
        yield from W_T.finditer(para)


def paragraph_plain(xml):
    lines = []
    for start, end in paragraph_spans(xml):
        parts = [
            html.unescape(m.group(2)).replace("\u00a0", " ")
            for m in visible_text_nodes(xml[start:end])
        ]
        lines.append("".join(parts))
    return lines


def sanitize_nbsp_xml(xml):
    def repl(match):
        attrs = match.group(1) or ""
        text = html.unescape(match.group(2)).replace("\u00a0", " ")
        if text[:1].isspace() or text[-1:].isspace():
            if "xml:space" not in attrs:
                attrs += ' xml:space="preserve"'
        return f"<w:t{attrs}>{esc(text)}</w:t>"

    return W_T.sub(repl, xml)


def open_paragraph(para):
    """يحوّل الفقرة ذاتية الإغلاق إلى فقرة مفتوحة قابلة لاستقبال نص."""
    stripped = para.rstrip()
    if stripped.endswith("/>") and stripped.startswith("<w:p"):
        slash = para.rfind("/>")
        return para[:slash] + "></w:p>"
    return para


def write_paragraph_text(para, text):
    para = open_paragraph(para)
    matches = list(W_T.finditer(para))
    if not matches:
        insert = mohanad_text_run(text)
        at = para.rfind("</w:p>")
        if at < 0:
            return para + insert
        return para[:at] + insert + para[at:]
    out = []
    last = 0
    for i, match in enumerate(matches):
        out.append(para[last : match.start()])
        value = text if i == 0 else ""
        attrs = match.group(1) or ""
        if value[:1].isspace() or value[-1:].isspace():
            if "xml:space" not in attrs:
                attrs += ' xml:space="preserve"'
        out.append(f"<w:t{attrs}>{esc(value)}</w:t>")
        last = match.end()
    out.append(para[last:])
    return "".join(out)


def apply_body_lines(xml, body):
    """يستبدل نص الفقرات بنسخة السكرتير. تنسيق كل فقرة (الخط والمحاذاة والإخفاء) يبقى."""
    lines = str(body).replace("\r\n", "\n").replace("\r", "\n").split("\n")
    spans = paragraph_spans(xml)
    if not spans:
        raise SystemExit("no_paragraphs")
    guard = 0
    while len(spans) < len(lines):
        guard += 1
        if guard > 80:
            raise SystemExit("too_many_lines")
        host = None
        for start, end in spans:
            if "<w:sectPr" not in xml[start:end]:
                host = (start, end)
        if host is None:
            host = spans[0]
        clone = re.sub(r"<w:sectPr\b.*?</w:sectPr>", "", xml[host[0] : host[1]], flags=re.S)
        xml = xml[: host[1]] + clone + xml[host[1] :]
        spans = paragraph_spans(xml)
    parts = []
    cursor = 0
    for i, (start, end) in enumerate(spans):
        parts.append(xml[cursor:start])
        parts.append(write_paragraph_text(xml[start:end], lines[i] if i < len(lines) else ""))
        cursor = end
    parts.append(xml[cursor:])
    return "".join(parts)


def ensure_ppr(para):
    match = re.search(r"<w:pPr\b[^>]*>.*?</w:pPr>|<w:pPr\b[^>]*/>", para, re.S)
    if match:
        return para, match.group(0), match.start(), match.end()
    gt = para.find(">")
    ppr = "<w:pPr></w:pPr>"
    para = para[: gt + 1] + ppr + para[gt + 1 :]
    return para, ppr, gt + 1, gt + 1 + len(ppr)


def set_tag(ppr, name, attrs):
    pattern = re.compile(rf"<{name}\b[^>]*/>")
    match = pattern.search(ppr)
    if not match:
        inner = ppr.rfind("</w:pPr>")
        if inner < 0:
            inner = ppr.rfind("/>")
            tag = "<" + name + "".join(f' w:{key}="{val}"' for key, val in attrs.items()) + "/>"
            return ppr[:inner] + ">" + tag + "</w:pPr>"
        tag = "<" + name + "".join(f' w:{key}="{val}"' for key, val in attrs.items()) + "/>"
        return ppr[:inner] + tag + ppr[inner:]
    tag = match.group(0)
    for key, val in attrs.items():
        if re.search(rf'\bw:{key}="', tag):
            tag = re.sub(rf'\bw:{key}="[^"]*"', f'w:{key}="{val}"', tag)
        else:
            tag = tag[:-2] + f' w:{key}="{val}"/>'
    return ppr[: match.start()] + tag + ppr[match.end() :]


def map_paragraphs(xml, fn):
    spans = paragraph_spans(xml)
    parts = []
    cursor = 0
    for index, (start, end) in enumerate(spans):
        parts.append(xml[cursor:start])
        parts.append(fn(index, xml[start:end]))
        cursor = end
    parts.append(xml[cursor:])
    return "".join(parts)


def apply_line_spacing(xml, percent):
    line = str(int(round(240 * (int(percent) / 100))))

    def one(_index, para):
        if not "".join(html.unescape(m.group(2)) for m in W_T.finditer(para)).strip():
            return para
        para, ppr, start, end = ensure_ppr(para)
        ppr = set_tag(ppr, "w:spacing", {"line": line, "lineRule": "auto"})
        return para[:start] + ppr + para[end:]

    return map_paragraphs(xml, one)


GREETING_PREFIXES = (
    "بسم الله",
    "السلام عليكم ورحمة",
    "السلام عليكم",
    "وبعد",
    "تحية طيبة",
)
CLOSING_PREFIXES = ("تحياتي", "وتقبلوا", "مع فائق", "والسلام عليكم")
TABLE_LABEL_ONLY = ("التاريخ", "اليوم", "الوقت", "المكان", "رقم الاجتماع")
ADDRESSEE_MARKERS = (
    "السادة/",
    "السادة /",
    "سعادة/",
    "سعادة الشيخ/",
    "سلمهم الله",
    "الموقرين",
    "حفظه الله",
    "حفظهم الله",
)
SIGNATURE_ROLE_MARKERS = ("المدير التنفيذي", "رئيس مجلس الإدارة")
BODY_CENTER_MIN_LEN = 90


def is_addressee_line(text):
    return any(marker in text for marker in ADDRESSEE_MARKERS)


def skip_centered_non_body(para, plain):
    jc = paragraph_jc(para)
    if jc not in ("center", "left"):
        return False
    return len(plain.strip()) < BODY_CENTER_MIN_LEN


def paragraph_jc(para):
    match = re.search(r'<w:jc\s+w:val="([^"]+)"', para)
    return match.group(1) if match else None


def paragraph_is_in_table(xml, para_start):
    before = xml[:para_start]
    return before.rfind("<w:tbl") > before.rfind("</w:tbl>")


def signature_paragraph_indexes(xml):
    spans = paragraph_spans(xml)
    texts = paragraph_plain(xml)
    targets = set()
    for index, text in enumerate(texts):
        if not any(marker in text for marker in SIGNATURE_ROLE_MARKERS):
            continue
        if paragraph_is_in_table(xml, spans[index][0]):
            continue
        targets.add(index)
        nxt = index + 1
        while nxt < len(texts) and not texts[nxt].strip():
            nxt += 1
        if nxt < len(texts) and not paragraph_is_in_table(xml, spans[nxt][0]):
            targets.add(nxt)
    return targets


def should_indent_body_paragraph(index, para, plain, sig_idx):
    if not plain.strip():
        return False
    if index in sig_idx:
        return False
    s = plain.strip()
    for prefix in GREETING_PREFIXES:
        if s.startswith(prefix):
            return False
    for prefix in CLOSING_PREFIXES:
        if s.startswith(prefix):
            return False
    if any(marker in s for marker in SIGNATURE_ROLE_MARKERS):
        return False
    if is_addressee_line(s):
        return False
    if skip_centered_non_body(para, plain):
        return False
    if s.count(".") >= 12:
        return False
    if re.match(r"^أ/\d+", s):
        return False
    if re.match(r"^\d{1,2}/\d{1,2}/\d{2,4}$", s):
        return False
    raw = s.rstrip("：: \u00a0")
    if raw in TABLE_LABEL_ONLY:
        return False
    return True


def apply_first_line_indent(xml, twips):
    """مسافة بادئة لأول سطر في فقرات متن الخطاب فقط."""
    indent = int(twips)
    if indent <= 0:
        return xml
    sig_idx = signature_paragraph_indexes(xml)

    def one(index, para):
        plain = "".join(html.unescape(m.group(2)) for m in W_T.finditer(para))
        if not should_indent_body_paragraph(index, para, plain, sig_idx):
            return para
        para, ppr, start, end = ensure_ppr(para)
        ppr = set_tag(ppr, "w:ind", {"firstLine": str(indent)})
        return para[:start] + ppr + para[end:]

    return map_paragraphs(xml, one)


def apply_signature_offset(xml, dx, dy):
    """يحرّك فقرة «المدير التنفيذي» وسطر الاسم الذي يليها معًا. dx لليمين وdy للأسفل، بوحدة twip."""
    targets = signature_paragraph_indexes(xml)
    if not targets:
        return xml
    frame = (
        f'<w:framePr w:w="6800" w:hRule="auto" w:wrap="around" '
        f'w:vAnchor="text" w:hAnchor="margin" w:x="{int(dx)}" w:y="{int(dy)}"/>'
    )

    def one(index, para):
        if index not in targets:
            return para
        para, ppr, start, end = ensure_ppr(para)
        if "<w:framePr" not in ppr:
            ppr = ppr.replace("<w:pPr>", "<w:pPr>" + frame, 1)
            if "<w:framePr" not in ppr:
                ppr = re.sub(r"(<w:pPr\b[^>]*>)", r"\1" + frame, ppr, count=1)
        return para[:start] + ppr + para[end:]

    return map_paragraphs(xml, one)


MOHANAD = {
    400: ("AL-Mohanad", False),
    700: ("AL-Mohanad Bold", True),
    800: ("AL-Mohanad Extra Bold", False),
}

def apply_font_weight(xml, weight):
    """يبدّل وجه الخط إلى أحد وجوه المهند الثلاثة. نص الحروف لا يتغير."""
    font, bold = MOHANAD[int(weight)]
    fonts = f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}" w:eastAsia="{font}" w:hint="cs"/>'
    marks = "<w:b/><w:bCs/>" if bold else ""

    def repl(match):
        tag = match.group(0)
        if tag.endswith("/>"):
            return "<w:rPr>" + fonts + marks + "</w:rPr>"
        tag = re.sub(r"<w:rFonts\b[^>]*/>", fonts, tag)
        tag = re.sub(r"<w:rFonts\b[^>]*>.*?</w:rFonts>", fonts, tag, flags=re.S)
        tag = re.sub(r"<w:bCs\b[^>]*/>", "", tag)
        tag = re.sub(r"<w:b\b[^>]*/>", "", tag)
        if "<w:rFonts" not in tag:
            tag = re.sub(r"(<w:rPr\b[^>]*>)", r"\1" + fonts, tag, count=1)
        if bold and "<w:b/>" not in tag and "<w:b " not in tag:
            tag = tag.replace(fonts, fonts + marks, 1)
        return tag

    return re.sub(r"<w:rPr\b[^>]*>.*?</w:rPr>|<w:rPr\b[^>]*/>", repl, xml, flags=re.S)


RUN_RE = re.compile(r"<w:r\b[^>]*>.*?</w:r>", re.S)
RFONTS_RE = re.compile(r"<w:rFonts\b([^>]*)/>")


def _rfonts_tag(face):
    return (
        f'<w:rFonts w:ascii="{face}" w:hAnsi="{face}" '
        f'w:cs="{face}" w:eastAsia="{face}" w:hint="cs"/>'
    )


def ensure_text_runs_mohanad(xml, face=OFFICIAL_FACE, bold=None):
    """يضيف w:rFonts فقط للتشغيلات بلا خط معرّف (بدون تغيير بولد/وجه الخط الموجود)."""
    fonts = _rfonts_tag(face)

    def repl(match):
        run = match.group(0)
        if not W_T.search(run):
            return run
        plain = "".join(html.unescape(m.group(2)) for m in W_T.finditer(run))
        if not plain.strip():
            return run
        if "<w:rFonts" in run:
            return run
        if "<w:rPr" not in run:
            return re.sub(r"(<w:r\b[^>]*>)", r"\1<w:rPr>" + fonts + "</w:rPr>", run, count=1)
        return re.sub(r"(<w:rPr\b[^>]*>)", r"\1" + fonts, run, count=1)

    return RUN_RE.sub(repl, xml)


def _put_font_attr(attrs, name, value):
    attrs = re.sub(rf'\s*w:{name}Theme="[^"]*"', "", attrs)
    if re.search(rf'\bw:{name}="', attrs):
        return re.sub(rf'\bw:{name}="[^"]*"', f'w:{name}="{value}"', attrs)
    return attrs + f' w:{name}="{value}"'


def bind_digit_font(xml, font="AL-Mohanad Bold"):
    """الأرقام تُرسم من خانة الخط اللاتيني. تُجعل نفس وجه المهند بولد دون تغيير الأرقام."""

    def one(match):
        run = match.group(0)
        plain = "".join(html.unescape(part.group(2)) for part in W_T.finditer(run))
        if not any(ch.isdigit() for ch in plain):
            return run
        found = RFONTS_RE.search(run)
        if not found:
            tag = f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:eastAsia="{font}" w:cs="{font}" w:hint="cs"/>'
            if "<w:rPr" in run:
                return re.sub(r"(<w:rPr\b[^>]*>)", r"\1" + tag, run, count=1)
            return re.sub(r"(<w:r\b[^>]*>)", r"\1<w:rPr>" + tag + "</w:rPr>", run, count=1)
        attrs = found.group(1)
        for name in ("ascii", "hAnsi", "eastAsia"):
            attrs = _put_font_attr(attrs, name, font)
        if not re.search(r'\bw:cs="', attrs):
            attrs = _put_font_attr(attrs, "cs", font)
        return run[: found.start()] + "<w:rFonts" + attrs + "/>" + run[found.end() :]

    return RUN_RE.sub(one, xml)


def normalize_official_fonts(xml, fallback="AL-Mohanad Bold"):
    """وجه غير المهند (مثل PT أو Tahoma) يُستبدل بمهند بولد. الأرقام تُرسم بمهند بولد. النص لا يتغير."""

    def one(match):
        attrs = match.group(1)
        cs_m = re.search(r'\bw:cs="([^"]*)"', attrs)
        cs = cs_m.group(1) if cs_m else ""
        if "mohanad" in cs.lower():
            arabic = cs
        else:
            arabic = fallback
        attrs = _put_font_attr(attrs, "cs", arabic)
        for name in ("ascii", "hAnsi", "eastAsia"):
            attrs = _put_font_attr(attrs, name, fallback)
        if "w:hint=" not in attrs:
            attrs += ' w:hint="cs"'
        return "<w:rFonts" + attrs + "/>"

    return bind_digit_font(re.sub(r"<w:rFonts\b([^>]*)/>", one, xml), fallback)


def stamp_style_font(files, font):
    path = "word/styles.xml"
    if path not in files:
        return
    styles = files[path].decode("utf-8")
    styles = styles.replace(
        '<w:rFonts w:asciiTheme="minorHAnsi" w:eastAsiaTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorBidi"/>',
        f'<w:rFonts w:ascii="{font}" w:eastAsia="{font}" w:hAnsi="{font}" w:cs="{font}"/>',
    )
    styles = styles.replace(
        '<w:rFonts w:ascii="Times New Roman" w:eastAsia="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>',
        f'<w:rFonts w:ascii="{font}" w:eastAsia="{font}" w:hAnsi="{font}" w:cs="{font}"/>',
    )
    files[path] = styles.encode("utf-8")


LETTER_TYPO_FIXES = (
    ("التمية", "التنمية"),
    ("تواصكم", "تواصلكم"),
    ("للمفوظين", "للمفوضين"),
    ("أخوانكم", "إخوانكم"),
    ("أن\u00a0 أنقل", "أن أنقل"),
    ("أن  أنقل", "أن أنقل"),
    (
        "عن تميزكم( البرامج التنموية والرعوية) في فإننا",
        "عن تميزكم في البرامج التنموية والرعوية فإننا",
    ),
    ("هذه العمل", "هذا العمل"),
)
ADDRESSEE_LEADING_IDS = frozenset({"sukr", "support-baskets", "support-chicken"})
ASSEMBLY_DRAFT_PAGE_RE = re.compile(
    r"\[\s*الصفحة\s+الثانية\s*:|\[\s*الصفحة\s+الثالثة\s*:",
    re.I,
)
SIGNATURE_LETTER_IDS = frozenset({"apology", "sukr", "tafweed", "request-eid", "receipt"})


def paragraph_has_visible(para):
    parts = [
        html.unescape(m.group(2)).replace("\u00a0", " ")
        for m in visible_text_nodes(para)
    ]
    return bool("".join(parts).strip())


def apply_typo_fixes(xml):
    def repl_wt(match):
        attrs = match.group(1) or ""
        text = html.unescape(match.group(2))
        for find, repl in LETTER_TYPO_FIXES:
            if find in text:
                text = text.replace(find, repl)
        if text[:1].isspace() or text[-1:].isspace():
            if "xml:space" not in attrs:
                attrs += ' xml:space="preserve"'
        return f"<w:t{attrs}>{esc(text)}</w:t>"

    xml = W_T.sub(repl_wt, xml)
    xml = re.sub(
        r"(<w:t[^>]*>آملين أن تحقق )هذه</w:t>",
        r"\1هذا</w:t>",
        xml,
        count=1,
    )
    long_pairs = [
        pair
        for pair in LETTER_TYPO_FIXES
        if len(pair[0]) > 12 and pair[0] in xml
    ]
    for find, repl in long_pairs:
        try:
            xml = apply_replacements(xml, [(find, repl)])
        except SystemExit:
            pass
    return xml


def remove_assembly_draft_markers(xml):
    def drop_para(match):
        para = match.group(0)
        plain = re.sub(r"<[^>]+>", "", para)
        if ASSEMBLY_DRAFT_PAGE_RE.search(plain):
            return ""
        return para

    return re.sub(r"<w:p\b[^>]*>.*?</w:p>", drop_para, xml, flags=re.S)


def trim_trailing_empty_paragraphs(xml):
    spans = paragraph_spans(xml)
    if not spans:
        return xml
    last_vis = -1
    for i, (start, end) in enumerate(spans):
        if paragraph_has_visible(xml[start:end]):
            last_vis = i
    if last_vis < 0:
        return xml
    end_keep = last_vis + 1
    if end_keep < len(spans) and not paragraph_has_visible(
        xml[spans[end_keep][0] : spans[end_keep][1]]
    ):
        end_keep += 1
    drop = set(range(end_keep, len(spans)))
    if not drop:
        return xml
    parts = []
    cursor = 0
    for idx, (start, end) in enumerate(spans):
        if idx in drop:
            parts.append(xml[cursor:start])
            cursor = end
    parts.append(xml[cursor:])
    return "".join(parts)


def normalize_signature_blocks(xml):
    targets = signature_paragraph_indexes(xml)
    if not targets:
        return xml

    def one(index, para):
        if index not in targets:
            return para
        plain = "".join(html.unescape(m.group(2)) for m in W_T.finditer(para))
        if not plain.strip():
            return para
        para, ppr, start, end = ensure_ppr(para)
        ppr = set_tag(ppr, "w:jc", {"val": "left"})
        ppr = re.sub(r"<w:ind\b[^>]*/>", "", ppr)
        ppr = re.sub(r"<w:ind\b[^>]*>.*?</w:ind>", "", ppr, flags=re.S)
        ppr = re.sub(r"<w:tabs\b[^>]*>.*?</w:tabs>", "", ppr, flags=re.S)
        para = para[:start] + ppr + para[end:]

        def trim_t(match):
            attrs = match.group(1) or ""
            text = html.unescape(match.group(2)).strip()
            if text[:1].isspace() or text[-1:].isspace():
                if "xml:space" not in attrs:
                    attrs += ' xml:space="preserve"'
            return f"<w:t{attrs}>{esc(text)}</w:t>"

        return W_T.sub(trim_t, para)

    return map_paragraphs(xml, one)


def prepend_addressee_spacing(xml, need=2):
    spans = paragraph_spans(xml)
    texts = paragraph_plain(xml)
    idx = next((i for i, t in enumerate(texts) if is_addressee_line(t)), None)
    if idx is None:
        return xml
    empty = sum(1 for t in texts[:idx] if not t.strip())
    missing = max(0, need - empty)
    if not missing:
        return xml
    insert_at = spans[idx][0]
    return xml[:insert_at] + ("<w:p/>" * missing) + xml[insert_at:]


def ensure_default_header_letterhead(files, donor):
    header = "word/header2.xml"
    if header not in files:
        return
    if header_has_background_image(files[header].decode("utf-8")):
        return
    with zipfile.ZipFile(donor) as z:
        files[header] = z.read(header)
        rel = "word/_rels/header2.xml.rels"
        if rel in z.namelist():
            files[rel] = z.read(rel)


def clean_minutes_header(files):
    path = "word/header1.xml"
    if path not in files:
        return
    text = files[path].decode("utf-8")

    def scrub_run(match):
        run = match.group(0)
        plain = "".join(html.unescape(m.group(2)) for m in W_T.finditer(run))
        if re.search(r"إدارة\s*\.{0,}", plain) and "." in plain:
            return ""
        if plain.strip() in ("إدارة", "إدارة "):
            return ""
        if re.fullmatch(r"\.+", plain.strip()):
            return ""
        return run

    files[path] = RUN_RE.sub(scrub_run, text).encode("utf-8")


PAGE_BREAK_XML = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'


def _split_body(xml):
    m = re.search(r"<w:body>(.*)</w:body>", xml, re.S)
    if not m:
        raise ValueError("bad_body")
    inner = m.group(1)
    sect = re.search(r"<w:sectPr\b.*?</w:sectPr>\s*$", inner, re.S)
    if sect:
        return inner[: sect.start()].rstrip(), sect.group(0)
    return inner.rstrip(), ""


def merge_docx_files(paths, dest):
    if not paths:
        raise SystemExit("merge_empty")
    failed = []
    valid = []
    for i, raw in enumerate(paths):
        p = Path(raw)
        try:
            with zipfile.ZipFile(p) as z:
                xml = z.read("word/document.xml").decode("utf-8")
            _split_body(xml)
            valid.append(p)
        except Exception:
            failed.append({"index": i, "error": "bad_docx"})
    if not valid:
        return {"docx": None, "failed": failed}
    with zipfile.ZipFile(valid[0]) as z:
        files = {i.filename: z.read(i.filename) for i in z.infolist() if not i.is_dir()}
    base_xml = files["word/document.xml"].decode("utf-8")
    content, sect_pr = _split_body(base_xml)
    merged = [content]
    for docx in valid[1:]:
        with zipfile.ZipFile(docx) as z:
            xml = z.read("word/document.xml").decode("utf-8")
        part, _ = _split_body(xml)
        merged.append(PAGE_BREAK_XML + part)
    new_xml = re.sub(
        r"<w:body>.*</w:body>",
        "<w:body>" + "".join(merged) + sect_pr + "</w:body>",
        base_xml,
        count=1,
        flags=re.S,
    )
    files["word/document.xml"] = new_xml.encode("utf-8")
    write_docx(files, dest)
    return {"docx": str(dest), "failed": failed}


def _pdf_path_for(docx, outdir):
    return Path(outdir) / f"{Path(docx).stem}.pdf"


def _soffice_convert(docx_paths, outdir, profile_dir, timeout=600):
    if not docx_paths:
        return subprocess.CompletedProcess(args=[], returncode=0, stdout=b"", stderr=b"")
    profile_dir.mkdir(parents=True, exist_ok=True)
    paths = [str(Path(p).resolve()) for p in docx_paths]
    cmd = [
        _soffice_bin(),
        "--headless",
        "--norestore",
        "--nolockcheck",
        "--nologo",
        f"-env:UserInstallation=file://{profile_dir}",
        "--convert-to",
        "pdf",
        "--outdir",
        str(outdir),
        *paths,
    ]
    return subprocess.run(cmd, capture_output=True, timeout=timeout)


def _convert_docx_one(docx, outdir, profile_dir):
    run = _soffice_convert([docx], outdir, profile_dir, timeout=180)
    pdf = _pdf_path_for(docx, outdir)
    if pdf.is_file():
        return str(pdf), None
    err = "pdf_missing"
    if run.returncode != 0:
        tail = run.stderr.decode("utf-8", "replace").strip()[-240:]
        if tail:
            err = tail
        else:
            err = "pdf_failed"
    return None, err


def to_pdf_many(docx_paths, outdir):
    outdir = Path(outdir)
    batch_profile = outdir / "lo-profile-batch"
    pdf_out = [None] * len(docx_paths)
    errors = []
    resolved = [str(Path(p).resolve()) for p in docx_paths]
    if not resolved:
        return {"pdf": pdf_out, "errors": errors}

    run = _soffice_convert(resolved, outdir, batch_profile, timeout=600)
    if run.returncode != 0:
        sys.stderr.write(run.stderr.decode("utf-8", "replace")[-2000:])

    missing = []
    for i, docx in enumerate(resolved):
        pdf = _pdf_path_for(docx, outdir)
        if pdf.is_file():
            pdf_out[i] = str(pdf)
        else:
            missing.append((i, docx))

    for i, docx in missing:
        one_profile = outdir / f"lo-retry-{i}"
        pdf_path, err = _convert_docx_one(docx, outdir, one_profile)
        if pdf_path:
            pdf_out[i] = pdf_path
        else:
            errors.append({"docx": docx, "error": err or "pdf_missing"})

    return {"pdf": pdf_out, "errors": errors}


def zip_files(entries, dest):
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for arc, src in entries:
            z.write(src, arc)
    return dest


def build_filled_files(job):
    root = Path(job["root"]).resolve()
    source = (root / job["source"]).resolve()
    letter_id = job.get("letterId") or ""
    if root not in source.parents and source != root:
        raise SystemExit("bad_source")
    with zipfile.ZipFile(source) as z:
        files = {i.filename: z.read(i.filename) for i in z.infolist() if not i.is_dir()}
    xml = files["word/document.xml"].decode("utf-8")
    rng = job.get("paragraphs")
    if rng:
        xml = slice_paragraphs(xml, int(rng[0]), int(rng[1]))
    xml = apply_typo_fixes(xml)
    xml = apply_replacements(xml, job.get("replacements") or [])
    for label, value in job.get("labelFills") or []:
        xml = fill_blank_after(xml, label, value)
    xml = strip_white_shading(xml)
    if letter_id == "assembly":
        xml = remove_assembly_draft_markers(xml)
    composed = paragraph_plain(xml)
    body = job.get("body")
    if isinstance(body, str):
        lines = body.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        if lines != composed:
            xml = apply_body_lines(xml, body)
    spacing = job.get("lineSpacing")
    if spacing not in (None, "", 100, "100"):
        xml = apply_line_spacing(xml, spacing)
    indent = job.get("firstLineIndent")
    if indent not in (None, "", 0, "0"):
        try:
            xml = apply_first_line_indent(xml, int(indent))
        except (TypeError, ValueError):
            pass
    sig = job.get("signature") or {}
    dx = int(sig.get("dx") or 0)
    dy = int(sig.get("dy") or 0)
    if dx or dy:
        xml = apply_signature_offset(xml, dx, dy)
    weight = job.get("fontWeight")
    try:
        weight_n = int(weight) if weight not in (None, "", "original") else 0
    except (TypeError, ValueError):
        weight_n = 0
    if weight_n in MOHANAD:
        xml = apply_font_weight(xml, weight_n)
        face, _bold_face = MOHANAD[weight_n]
        xml = ensure_text_runs_mohanad(xml, face)
    else:
        face = OFFICIAL_FACE
        xml = bind_digit_font(xml)
        xml = ensure_text_runs_mohanad(xml)
    xml = trim_trailing_empty_paragraphs(xml)
    if letter_id in SIGNATURE_LETTER_IDS:
        xml = normalize_signature_blocks(xml)
    if letter_id in ADDRESSEE_LEADING_IDS:
        xml = prepend_addressee_spacing(xml)
    xml = sanitize_nbsp_xml(xml)
    composed = paragraph_plain(xml)
    files["word/document.xml"] = xml.encode("utf-8")
    if weight_n in MOHANAD:
        stamp_style_font(files, face)
    image_doc = (root / job["letterheadDoc"]).resolve()
    donor = (root / job["donor"]).resolve()
    with zipfile.ZipFile(image_doc) as z:
        image = z.read("word/media/image1.jpg")
    if not any(name.startswith("word/header") and name.endswith(".xml") for name in files):
        graft_letterhead(files, donor, image)
    ensure_default_header_letterhead(files, donor)
    if letter_id == "minutes":
        clean_minutes_header(files)
    fit_official_a4(files, image)
    return files, composed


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


def run_fill(job):
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    name = job.get("docxName") or "letter.docx"
    docx = out / name
    files, composed = build_filled_files(job)
    write_docx(files, docx)
    result = {"docx": str(docx)}
    if job.get("emitText"):
        result["text"] = "\n".join(composed)
    formats = set(job.get("formats") or ["docx"])
    if "pdf" in formats or "png" in formats:
        pdf = to_pdf(docx, out)
        result["pdf"] = str(pdf)
        if "png" in formats:
            png = out / "preview.png"
            to_png(pdf, png)
            result["png"] = str(png)
    return result


def run_batch_docx(job):
    shared = job["shared"]
    out_dir = Path(job["outDir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    docx_paths = []
    errors = []
    for entry in job.get("entries") or []:
        one = dict(shared)
        one.update(entry)
        one["outDir"] = str(out_dir)
        one["formats"] = ["docx"]
        row = entry.get("rowIndex")
        try:
            docx_paths.append(run_fill(one)["docx"])
        except SystemExit as e:
            docx_paths.append(None)
            errors.append({"row": row, "error": str(e) or "fill_failed"})
        except Exception as e:
            docx_paths.append(None)
            errors.append({"row": row, "error": str(e) or "fill_failed"})
    return {"docx": docx_paths, "errors": errors}


def main():
    job = json.load(sys.stdin)
    op = job.get("op", "fill")
    if op == "fill":
        json.dump(run_fill(job), sys.stdout)
        return
    if op == "batch_docx":
        json.dump(run_batch_docx(job), sys.stdout)
        return
    if op == "convert_docx":
        json.dump(to_pdf_many(job.get("docx") or [], job["outDir"]), sys.stdout)
        return
    if op == "merge_docx":
        dest = Path(job["out"])
        json.dump(merge_docx_files(job.get("docx") or [], dest), sys.stdout)
        return
    if op == "zip_files":
        entries = [(item["arc"], item["path"]) for item in job.get("files") or []]
        dest = Path(job["out"])
        zip_files(entries, dest)
        json.dump({"zip": str(dest)}, sys.stdout)
        return
    raise SystemExit("bad_op")


if __name__ == "__main__":
    try:
        main()
    except SystemExit as e:
        if str(e):
            sys.stderr.write(str(e))
        raise
