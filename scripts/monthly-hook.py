#!/usr/bin/env python3
"""ربط «الزاد في شهر» بملف index.html بأقل تعديل ممكن (قابل لإعادة التشغيل بأمان بعد أي دمج)."""
import re, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
orig = s
def once(marker, old, new, count=1):
    global s
    if marker in s: return
    if old not in s: sys.exit('anchor not found: ' + old[:80])
    s = s.replace(old, new, count)
ICON = '<svg class="mic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5zM3.5 10h17M8 3.5v4M16 3.5v4M8 14h4M8 17h7"/></svg>'
# 1) الأنماط
once('assets/monthly/monthly-editor.css', '</style></head><body>', '</style><link rel="stylesheet" href="assets/monthly/monthly-editor.css"></head><body>')
# 2) رابط القائمة تحت أدوات قسم الإعلام
m = re.search(r'<a href="#wa-dp" data-v="wa-dp" class="mtool">.*?</a>', s)
if 'href="#monthly"' not in s:
    if not m: sys.exit('menu anchor missing')
    s = s[:m.end()] + '<a href="#monthly" data-v="monthly" class="mtool">' + ICON + '<span>الزاد في شهر</span></a>' + s[m.end():]
# 3) القسم
if 'id="v-monthly"' not in s:
    i = s.index('<section class="view wrap icv" id="v-wa-dp" hidden>'); j = s.index('</section>', i) + len('</section>')
    s = s[:j] + '\n<section class="view wrap" id="v-monthly" hidden>\n  <h2>الزاد في شهر</h2>\n  <div id="moApp"></div>\n</section>' + s[j:]
# 4) التوجيه وعنوان المسار
once("monthly:$('#v-monthly')", "'wa-dp':$('#v-wa-dp')", "'wa-dp':$('#v-wa-dp'),monthly:$('#v-monthly')")
once("monthly:['أدوات قسم الإعلام','الزاد في شهر']", "'wa-dp':['أدوات قسم الإعلام','صورة عرض واتس اب']", "'wa-dp':['أدوات قسم الإعلام','صورة عرض واتس اب'],monthly:['أدوات قسم الإعلام','الزاد في شهر']")
s = s.replace("['sec-media','endcard','qr','wa-dp'].includes(k)", "['sec-media','endcard','qr','wa-dp','monthly'].includes(k)")
# 5) الصلاحيات: أداة لقسم الإعلام فقط (والمدير)
once("mediaTools: ['endcard','qr','audio','wa-dp','monthly']", "mediaTools: ['endcard','qr','audio','wa-dp']", "mediaTools: ['endcard','qr','audio','wa-dp','monthly']")
once("'audio','wa-dp','monthly'] }", "tools: ['endcard','qr','welcome-back','prof-cert','audio','wa-dp'] }", "tools: ['endcard','qr','welcome-back','prof-cert','audio','wa-dp','monthly'] }")
once("'prof-cert','wa-dp','monthly','pptx'", "'prof-cert','wa-dp','pptx'", "'prof-cert','wa-dp','monthly','pptx'")
once("'wa-dp','monthly','endcard','qr','about'", "'wa-dp','endcard','qr','about','lguide'", "'wa-dp','monthly','endcard','qr','about','lguide'")
once('"wa-dp": "sec-media", monthly: "sec-media"', '"wa-dp": "sec-media", logo:', '"wa-dp": "sec-media", monthly: "sec-media", logo:')
once("['#monthly','الزاد في شهر']", "['#wa-dp','صورة عرض واتس اب'],", "['#wa-dp','صورة عرض واتس اب'],\n    ['#monthly','الزاد في شهر'],")
# 6) السكربتات (بعد سكربتات المنصة)
once('assets/monthly/monthly-editor.js', '</script>\n</body></html>', '</script>\n<script src="assets/monthly/monthly-core.js" defer></script>\n<script src="assets/monthly/monthly-render.js" defer></script>\n<script src="assets/monthly/monthly-editor.js" defer></script>\n</body></html>')
if s != orig:
    open(p, 'w', encoding='utf-8').write(s); print('hooked')
else: print('already hooked')
