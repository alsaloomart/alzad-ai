"""فحص «الزاد في شهر» في متصفح حقيقي (Chromium) على 390×844 و820×1180 و1440×900 مع لقطات.
التشغيل: PORT=8795 node server.mjs & ثم python3 tests/e2e/monthly_e2e.py"""
import json, os, sys, time, base64
from playwright.sync_api import sync_playwright
BASE = os.environ.get('BASE', 'http://127.0.0.1:8795/')
OUT = os.environ.get('OUT', '/workspace/previews')
os.makedirs(OUT, exist_ok=True)
ME = {"authenticated": True, "user": {"email": "admin@alzaad.org.sa", "name": "مدير المنصة", "role": "admin", "departments": "*"}, "capabilities": {"manageTemplates": True}}
TPL = {"canEdit": True, "templates": [{"id": i, "kind": "builtin", "title": t, "visibility": ["sec-media"], "status": "published"} for i, t in [("monthly", "الزاد في شهر"), ("wa-dp", "صورة عرض واتس اب"), ("endcard", "كليشة الختام"), ("qr", "حركة الباركود")]]}
results, errors = [], []
def ok(name, cond, extra=''):
    results.append((name, bool(cond), extra)); print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(extra) if extra else ''))
def mocks(page):
    page.route('**/api/auth/me', lambda r: r.fulfill(json=ME))
    page.route('**/api/templates', lambda r: r.fulfill(json=TPL))
    page.route('**/api/logos', lambda r: r.fulfill(json={"logos": [], "canEdit": False}))
    page.route('**/api/visibility', lambda r: r.fulfill(json={"visibility": {}}))
def open_page(b, w, h, touch=False, mobile=False, fresh=True, ctx=None):
    if ctx is None:
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=touch, is_mobile=mobile, locale='ar-SA')
    p = ctx.new_page(); mocks(p)
    p.on('pageerror', lambda e: errors.append(f'{w}x{h} pageerror: {e}'))
    p.on('console', lambda m: errors.append(f'{w}x{h} console: {m.text}') if m.type == 'error' and 'favicon' not in m.text and 'Failed to load resource' not in m.text else None)
    p.goto(BASE + '#monthly', wait_until='networkidle')
    p.wait_for_function('window.ZadMonthly && window.ZadMonthly.doc && document.querySelector("#moCv").width > 0', timeout=20000)
    p.wait_for_timeout(1200)
    return ctx, p
def overflow(p):
    return p.evaluate('document.documentElement.scrollWidth - window.innerWidth')
def shot_export(p, path, ids=None):
    data = p.evaluate('''async (ids) => { const r = await ZadMonthly.renderExport(1, ids); return r.canvas.toDataURL('image/png'); }''', ids)
    open(path, 'wb').write(base64.b64decode(data.split(',')[1]))
def set_news(p, n):
    p.evaluate('''(n) => { const Z = ZadMonthly, C = ZadMonthlyCore; Z.change(() => { const d = Z.doc; let news = d.design.elements.filter(e => e.kind === 'news' && !e.main);
      while (news.length > n - 1) { C.removeEls(d, [news[news.length - 1].id]); news = d.design.elements.filter(e => e.kind === 'news' && !e.main); }
      while (news.length < n - 1) { C.addCard(d, 'news'); news = d.design.elements.filter(e => e.kind === 'news' && !e.main); } C.tidy(d); }); }''', n)
    p.wait_for_timeout(300)

with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--font-render-hinting=none'])
    # ---------------- الكمبيوتر ----------------
    ctx, p = open_page(b, 1440, 900)
    ok('desktop: no horizontal overflow', overflow(p) <= 0, overflow(p))
    ok('desktop: menu link under media tools', p.evaluate('!!document.querySelector(\'a.mtool[href="#monthly"]\')'))
    ok('desktop: title pen right after title text', p.evaluate('''(() => { const h = document.querySelector('#v-monthly h2'); const pen = h.querySelector('.mo-hpen'); const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? 1 : 2 }); const tn = w.nextNode(); const r = document.createRange(); r.selectNodeContents(tn); if (getComputedStyle(h.querySelector('.tpl-page-pen') || pen).display !== 'none' && h.querySelector('.tpl-page-pen')) return false; const tr = r.getBoundingClientRect(), pr = pen.getBoundingClientRect(); return Math.abs(tr.left - pr.right) < 24; })()'''))
    p.screenshot(path=f'{OUT}/monthly-desktop.png')
    # التحديد: الضغط على بطاقة يحددها ويظهر اسمها في رأس الخصائص
    info = p.evaluate('''() => { const d = ZadMonthly.doc; const n = d.design.elements.filter(e => e.kind === 'news'); return { a: n[1], b: n[2], scale: 0 }; }''')
    A, B = info['a'], info['b']
    def scr(x, y):
        return p.evaluate('([x,y]) => { const r = document.querySelector("#moPage").getBoundingClientRect(); const vp = document.querySelector("#moVp"); return null; }', [x, y])
    p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const vp = document.querySelector("#moVp"); const s = parseFloat(getComputedStyle(document.querySelector("#moPage")).width) / d.page.w; vp.scrollTop = Math.max(0, e.y * s - 60); }', A['id'])
    p.wait_for_timeout(200)
    def center(el):
        return p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const r = document.querySelector("#moPage").getBoundingClientRect(); const s = r.width / d.page.w; return [r.left + (e.x + e.w/2) * s, r.top + (e.y + e.h/2) * s, s]; }', el)
    cx, cy, s = center(A['id'])
    p.mouse.click(cx, cy); p.wait_for_timeout(200)
    ok('select: clicking a card selects only it', p.evaluate('ZadMonthly.sel') == [A['id']])
    ok('select: panel header shows the card name', p.evaluate('document.querySelector(".mo-pname span").textContent') == A['name'])
    ok('select: handles visible', p.evaluate('document.querySelectorAll(".mo-hdl").length') == 8)
    p.screenshot(path=f'{OUT}/monthly-desktop-selected.png')
    # تعديل A لا يغير B
    b0 = json.dumps(p.evaluate('(id) => { const d = ZadMonthly.doc; return [d.design.elements.find(q => q.id === id), d.content[id]]; }', B['id']), sort_keys=True)
    p.click('#moPanel [data-tab="color"]'); p.wait_for_timeout(150)
    p.click('#moPanel [data-col="s:bg"][data-k="burg"]'); p.wait_for_timeout(150)
    p.click('#moPanel [data-tab="text"]'); p.wait_for_timeout(150)
    p.fill('#moPanel [data-b="c:title"]', 'خبر معدل للاختبار'); p.wait_for_timeout(200)
    b1 = json.dumps(p.evaluate('(id) => { const d = ZadMonthly.doc; return [d.design.elements.find(q => q.id === id), d.content[id]]; }', B['id']), sort_keys=True)
    ok('edit A (color + title) leaves B identical', b0 == b1)
    ok('edit A applied', p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).style.bg.k', A['id']) == 'burg')
    # السحب (تغيير الحجم) لا يحرك B
    bx = p.evaluate('(id) => { const e = ZadMonthly.doc.design.elements.find(q => q.id === id); return [e.x, e.y]; }', B['id'])
    w0 = p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).h', A['id'])
    hd = p.locator('.mo-hdl[data-h="s"]').bounding_box()
    p.mouse.move(hd['x'] + hd['width'] / 2, hd['y'] + hd['height'] / 2); p.mouse.down(); p.mouse.move(hd['x'] + 12, hd['y'] - 60, steps=8); p.mouse.up(); p.wait_for_timeout(200)
    w1 = p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).h', A['id'])
    ok('resize by handle changes height', w1 < w0, f'{w0} -> {w1}')
    bx2 = p.evaluate('(id) => { const e = ZadMonthly.doc.design.elements.find(q => q.id === id); return [e.x, e.y]; }', B['id'])
    ok('resize A in grid mode leaves B x/y unchanged', bx == bx2, f'{bx} {bx2}')
    p.evaluate('ZadMonthly.undo()'); p.wait_for_timeout(150)
    ok('undo restores height', p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).h', A['id']) == w0)
    p.evaluate('ZadMonthly.redo()'); p.wait_for_timeout(150)
    ok('redo re-applies', p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).h', A['id']) == w1)
    # تحريك حر في الوضع الحر
    p.evaluate('() => ZadMonthly.change(() => { ZadMonthly.doc.page.mode = "free"; })')
    cx, cy, s = center(A['id'])
    x0 = p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).x', A['id'])
    p.mouse.move(cx, cy); p.mouse.down(); p.mouse.move(cx - 40, cy + 10, steps=6); p.mouse.up(); p.wait_for_timeout(200)
    x1 = p.evaluate('(id) => ZadMonthly.doc.design.elements.find(q => q.id === id).x', A['id'])
    ok('drag moves the card (free mode)', x1 != x0, f'{x0} -> {x1}')
    p.evaluate('() => { ZadMonthly.undo(); ZadMonthly.change(() => { ZadMonthly.doc.page.mode = "grid"; }); }')
    # زر + يضيف بطاقة ويحددها
    n0 = p.evaluate('ZadMonthly.doc.design.elements.filter(e => e.kind === "news").length')
    p.click('.mo-tb.mo-add'); p.wait_for_timeout(300)
    n1 = p.evaluate('ZadMonthly.doc.design.elements.filter(e => e.kind === "news").length')
    ok('plus button adds a news card and selects it', n1 == n0 + 1 and p.evaluate('ZadMonthly.doc.design.elements.find(e => e.id === ZadMonthly.sel[0]).kind') == 'news')
    ok('dashed + tile present on canvas', p.evaluate('!!document.querySelector("#moAddTile")'))
    p.screenshot(path=f'{OUT}/monthly-desktop-added.png')
    p.click('#moAddTile'); p.wait_for_timeout(300)
    ok('dashed + tile adds a card', p.evaluate('ZadMonthly.doc.design.elements.filter(e => e.kind === "news").length') == n1 + 1)
    # الحفظ التلقائي وإعادة التحميل
    p.evaluate('() => ZadMonthly.change(() => { const d = ZadMonthly.doc; const h = d.design.elements.find(e => e.kind === "header"); d.content[h.id].title = "الزاد في شهر — اختبار الحفظ"; })')
    p.wait_for_timeout(1200)
    p.reload(wait_until='networkidle'); p.wait_for_function('window.ZadMonthly && ZadMonthly.doc', timeout=20000); p.wait_for_timeout(800)
    ok('autosave survives reload', p.evaluate('(() => { const d = ZadMonthly.doc; const h = d.design.elements.find(e => e.kind === "header"); return d.content[h.id].title; })()') == 'الزاد في شهر — اختبار الحفظ')
    # JSON ذهابًا وإيابًا
    j = p.evaluate('ZadMonthly.exportJSONText()')
    before = p.evaluate('JSON.stringify({p: ZadMonthly.doc.page, d: ZadMonthly.doc.design, c: ZadMonthly.doc.content, t: ZadMonthly.doc.dates})')
    p.evaluate('() => ZadMonthly.change(() => { ZadMonthly.doc.design.elements.pop(); })')
    ok('JSON import accepted', p.evaluate('(t) => ZadMonthly.importText(t)', j))
    after = p.evaluate('JSON.stringify({p: ZadMonthly.doc.page, d: ZadMonthly.doc.design, c: ZadMonthly.doc.content, t: ZadMonthly.doc.dates})')
    ok('JSON round trip identical', before == after)
    # تصدير PNG بلا مقابض: نفس بكسلات الرسم بدون الطبقة العلوية
    p.evaluate('(id) => ZadMonthly.select([id])', A['id'])
    shot_export(p, f'{OUT}/monthly-export.png')
    dims = p.evaluate('async () => { const r = await ZadMonthly.renderExport(1); return [r.canvas.width, r.canvas.height, ZadMonthly.doc.page.w, ZadMonthly.doc.page.h]; }')
    ok('PNG export matches page size at 1x', dims[0] == dims[2] and dims[1] == dims[3], dims)
    # بكسل في موضع مقبض التحديد يجب ألا يكون لون المقبض (أبيض بحد عنابي) — نقارن مع رسم بلا تحديد
    same = p.evaluate('''async (id) => { const a = await ZadMonthly.renderExport(1); ZadMonthly.select([]); const b = await ZadMonthly.renderExport(1); ZadMonthly.select([id]);
      const da = a.canvas.getContext('2d').getImageData(0,0,a.canvas.width,a.canvas.height).data, db = b.canvas.getContext('2d').getImageData(0,0,b.canvas.width,b.canvas.height).data; if (da.length !== db.length) return false; for (let i = 0; i < da.length; i += 997) if (da[i] !== db[i]) return false; return true; }''', A['id'])
    ok('export has no selection handles (identical with/without selection)', same)
    dims2 = p.evaluate('async (id) => { const r = await ZadMonthly.renderExport(2, [id]); const e = ZadMonthly.doc.design.elements.find(q => q.id === id); return [r.canvas.width, Math.round(e.w*2)]; }', A['id'])
    ok('single-card export at 2x', abs(dims2[0] - dims2[1]) <= 1, dims2)
    shot_export(p, f'{OUT}/monthly-export-card.png', [A['id']])
    # قلم الهيدر ونافذة التاريخ
    p.evaluate('ZadMonthly.select([])'); p.click('#v-monthly h2 .mo-hpen'); p.wait_for_timeout(400)
    ok('header pen opens header dialog', p.evaluate('!!document.querySelector("#moHdr")'))
    p.screenshot(path=f'{OUT}/monthly-header-pen.png')
    p.keyboard.press('Escape'); p.wait_for_timeout(200)
    p.click('.mo-chip'); p.wait_for_timeout(300)
    ok('date chip opens date dialog (Hijri tab default)', p.evaluate('document.querySelector("#moDates [data-dtab=h]").getAttribute("aria-selected")') == 'true')
    p.click('#moDates [data-dmode="range"]'); p.click('#moDates [data-dm="5"]'); p.click('#moDates [data-dend="2"]'); p.click('#moDates [data-dm="6"]'); p.wait_for_timeout(300)
    prev = p.evaluate('document.querySelector("#moDprev").textContent')
    ok('date range Hijri auto-converts Gregorian', 'جمادى الأولى' in prev and 'جمادى الآخرة' in prev and 'م' in prev, prev)
    p.screenshot(path=f'{OUT}/monthly-date-editor.png')
    p.click('#moDates [data-dnow]'); p.keyboard.press('Escape'); p.wait_for_timeout(200)
    # مكتبة الشعارات
    p.evaluate('(id) => ZadMonthly.select([id])', A['id']); p.evaluate('ZadMonthly.openLogoLib()'); p.wait_for_timeout(600)
    p.screenshot(path=f'{OUT}/monthly-logo-library.png')
    p.click('#moLogos [data-lg="asset:white"]'); p.wait_for_timeout(800)
    ok('logo inserted into selected card', p.evaluate('(id) => (ZadMonthly.doc.content[id].logo || {}).src', A['id']) == 'asset:white')
    p.screenshot(path=f'{OUT}/monthly-logo-in-card.png')
    # البروز: صورة خلفية وطبقة شخص PNG
    p.evaluate('''async (id) => { const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
      const bg = mk(900, 700, (x, w, h) => { const g = x.createLinearGradient(0,0,0,h); g.addColorStop(0,'#c9c3c3'); g.addColorStop(1,'#8f8888'); x.fillStyle = g; x.fillRect(0,0,w,h); });
      const person = mk(600, 900, (x, w, h) => { x.fillStyle = '#383838'; x.beginPath(); x.arc(w/2, 230, 130, 0, 7); x.fill(); x.beginPath(); x.moveTo(60, h); x.quadraticCurveTo(80, 420, w/2, 400); x.quadraticCurveTo(w-80, 420, w-60, h); x.fill(); });
      const put = async (c) => { const blob = await new Promise(r => c.toBlob(r, 'image/png')); const key = 'b:test' + Math.random().toString(36).slice(2); const db = await new Promise(ok => { const r = indexedDB.open('zad-monthly', 1); r.onsuccess = () => ok(r.result); }); await new Promise(ok => { const t = db.transaction('blobs','readwrite'); t.objectStore('blobs').put(blob, key); t.oncomplete = ok; }); return key; };
      const k1 = await put(bg), k2 = await put(person);
      ZadMonthly.change(() => { const d = ZadMonthly.doc; d.content[id].img = k1; d.content[id].cut = k2; d.content[id].cutSame = false; d.content[id].logo = null; const e = d.design.elements.find(q => q.id === id); e.style.pop.on = true; e.style.pop.lift = 22; e.style.pop.scale = 95; });
      await ZadMonthly.load(ZadMonthly.doc.id); }''', A['id'])
    p.wait_for_timeout(1500)
    shot_export(p, f'{OUT}/monthly-popout.png', [A['id']])
    p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const vp = document.querySelector("#moVp"); const s = parseFloat(getComputedStyle(document.querySelector("#moPage")).width) / d.page.w; vp.scrollTop = Math.max(0, e.y * s - 120); ZadMonthly.select([id]); }', A['id'])
    p.wait_for_timeout(300); p.screenshot(path=f'{OUT}/monthly-popout-editor.png')
    # الأعداد 3 و8 و12
    for n in (3, 8, 12):
        set_news(p, n)
        news = p.evaluate('ZadMonthly.doc.design.elements.filter(e => e.kind === "news" && !e.hidden).length')
        ov = p.evaluate('(() => { const f = ZadMonthly.doc.design.elements.filter(e => e.flow && !e.hidden); for (let i = 0; i < f.length; i++) for (let j = i+1; j < f.length; j++) if (ZadMonthlyCore.inter(f[i], f[j])) return true; return false; })()')
        ok(f'count {n}: {news} news cards, no overlap', news == n and not ov)
        shot_export(p, f'{OUT}/monthly-count-{n}.png')
    set_news(p, 5)
    ok('desktop: no horizontal overflow after edits', overflow(p) <= 0)
    ctx.close()
    # ---------------- الآيباد ----------------
    ctx, p = open_page(b, 820, 1180, touch=True, mobile=True)
    ok('iPad: no horizontal overflow', overflow(p) <= 0, overflow(p))
    p.screenshot(path=f'{OUT}/monthly-ipad.png')
    # لمس: نقرة تحدد البطاقة وتفتح اللوحة السفلية
    nid = p.evaluate('ZadMonthly.doc.design.elements.find(e => e.kind === "news").id')
    p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const vp = document.querySelector("#moVp"); const s = parseFloat(getComputedStyle(document.querySelector("#moPage")).width) / d.page.w; vp.scrollTop = Math.max(0, e.y * s - 20); }', nid)
    p.wait_for_timeout(200)
    c = p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const r = document.querySelector("#moPage").getBoundingClientRect(); const s = r.width / d.page.w; return [r.left + (e.x + e.w/2) * s, r.top + (e.y + Math.min(e.h/2, 80/s)) * s]; }', nid)
    p.touchscreen.tap(c[0], c[1]); p.wait_for_timeout(500)
    ok('iPad: tap selects card and opens bottom sheet', p.evaluate('ZadMonthly.sel[0]') == nid and p.evaluate('document.querySelector("#moPanel").dataset.sheet') == 'half')
    p.screenshot(path=f'{OUT}/monthly-ipad-sheet.png')
    ok('iPad: no horizontal overflow with sheet', overflow(p) <= 0)
    ctx.close()
    # ---------------- الجوال ----------------
    ctx, p = open_page(b, 390, 844, touch=True, mobile=True)
    ok('mobile: no horizontal overflow', overflow(p) <= 0, overflow(p))
    p.screenshot(path=f'{OUT}/monthly-mobile.png')
    nid = p.evaluate('ZadMonthly.doc.design.elements.find(e => e.kind === "news").id')
    c = p.evaluate('(id) => { const d = ZadMonthly.doc; const e = d.design.elements.find(q => q.id === id); const r = document.querySelector("#moPage").getBoundingClientRect(); const s = r.width / d.page.w; return [r.left + (e.x + e.w/2) * s, r.top + (e.y + e.h/2) * s]; }', nid)
    p.evaluate('(y) => { document.querySelector("#moVp").scrollTop = 0; }', 0)
    p.touchscreen.tap(c[0], c[1]); p.wait_for_timeout(600)
    ok('mobile: tap selects and opens bottom sheet (half)', p.evaluate('document.querySelector("#moPanel").dataset.sheet') == 'half')
    p.screenshot(path=f'{OUT}/monthly-mobile-sheet.png')
    p.click('.mo-chip'); p.wait_for_timeout(300)
    ok('mobile: date dialog is full screen', p.evaluate('document.querySelector("#moDates").classList.contains("full")'))
    p.screenshot(path=f'{OUT}/monthly-mobile-date.png')
    p.keyboard.press('Escape')
    ok('mobile: no horizontal overflow at end', overflow(p) <= 0)
    ctx.close(); b.close()
# الظهور: الزائر وموظف قسم آخر لا يريان «الزاد في شهر» ولا يفتحانه (والخادم يُرجع القوائم المرئية لهم فقط)
def denied(label, me, tpl):
    with sync_playwright() as pw:
        b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 1440, 'height': 900}, locale='ar-SA'); p = ctx.new_page()
        p.route('**/api/auth/me', lambda r: r.fulfill(json=me))
        p.route('**/api/templates', lambda r: r.fulfill(json=tpl))
        p.route('**/api/logos', lambda r: r.fulfill(json={"logos": [], "canEdit": False}))
        p.route('**/api/visibility', lambda r: r.fulfill(json={"visibility": {}}))
        p.goto(BASE + '#monthly', wait_until='networkidle'); p.wait_for_timeout(1500)
        st = p.evaluate("""() => { const v = document.querySelector('#v-monthly'); const a = document.querySelector('a[data-v="monthly"]');
          return { open: !!v && !v.hidden && v.offsetParent !== null, editor: !!document.querySelector('#moCv'), link: !!a && a.offsetParent !== null && !a.hidden, hash: location.hash }; }""")
        ok(f'{label}: cannot open «الزاد في شهر»', not st['open'] and not st['editor'], st)
        ok(f'{label}: menu link hidden', not st['link'], st)
        p.screenshot(path=f'{OUT}/monthly-denied-{label}.png'); b.close()
OTHER = {"canEdit": False, "templates": [{"id": "cert", "kind": "builtin", "title": "شهادة", "visibility": ["sec-hr"], "status": "published"}]}
denied('guest', {"authenticated": False}, {"canEdit": False, "templates": []})
denied('hr-employee', {"authenticated": True, "user": {"email": "hr@alzaad.org.sa", "name": "موظف الموارد", "role": "staff", "departments": ["sec-hr"]}, "capabilities": {}}, OTHER)
ok('no JS errors', not errors, errors[:5])
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} passed')
sys.exit(1 if fails else 0)
