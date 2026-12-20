# Builds the pitch deck (PPTX + HTML for PDF) and idea submission (DOCX + HTML for PDF)
# from content.py.
#   pip install python-pptx python-docx
#   python submission/src/build.py && node submission/src/pdf.mjs
import html, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from content import *  # noqa
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from docx import Document
from docx.shared import Pt as DPt, RGBColor as DRGB, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
IMG = os.path.join(ROOT, 'src', 'img')
BUILD = os.path.join(ROOT, 'build'); os.makedirs(BUILD, exist_ok=True)
BG, PANEL, SURF, LINE = '101512', '151C17', '202A22', '344238'
ACC, INK, MUTED, WARN, RED = 'B8EE65', 'F1F4EF', 'A1ADA3', 'E8AA46', 'DC2626'
FONT = 'Segoe UI'
rgb = lambda h: RGBColor.from_string(h)

# ---------------------------------------------------------------- PPTX
prs = Presentation(); prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
blank = prs.slide_layouts[6]

def rect(s, x, y, w, h, fill=SURF, line=LINE, shape=MSO_SHAPE.ROUNDED_RECTANGLE):
    r = s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    r.fill.solid(); r.fill.fore_color.rgb = rgb(fill)
    if line: r.line.color.rgb = rgb(line); r.line.width = Pt(0.75)
    else: r.line.fill.background()
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE: r.adjustments[0] = 0.06
    r.shadow.inherit = False
    return r

def text(s, x, y, w, h, runs, size=16, color=INK, bold=False, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=None):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf = tb.text_frame
    tf.word_wrap = True; tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = Inches(0.05); tf.margin_top = tf.margin_bottom = Inches(0.03)
    paras = runs if isinstance(runs, list) else [runs]
    for i, p in enumerate(paras):
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = align
        if spacing: para.space_after = Pt(spacing)
        segs = p if isinstance(p, tuple) and isinstance(p[0], tuple) else ((p if isinstance(p, tuple) else (p, {})),)
        for seg, opt in segs:
            r = para.add_run(); r.text = seg
            f = r.font; f.name = FONT; f.size = Pt(opt.get('size', size)); f.bold = opt.get('bold', bold)
            f.color.rgb = rgb(opt.get('color', color))
    return tb

def bullets(s, x, y, w, h, items, size=15, color=INK, dot=ACC, spacing=8):
    return text(s, x, y, w, h, [(('●  ', {'color': dot, 'size': size - 5}), (it, {})) for it in items], size=size, color=color, spacing=spacing)

def base(title, n):
    s = prs.slides.add_slide(blank)
    s.background.fill.solid(); s.background.fill.fore_color.rgb = rgb(BG)
    rect(s, 0, 0, 13.333, 0.08, fill=ACC, line=None, shape=MSO_SHAPE.RECTANGLE)
    if title: text(s, 0.6, 0.35, 12, 0.7, title, size=30, bold=True)
    text(s, 0.6, 7.0, 8, 0.35, (('ARRIVE ', {'bold': True}), ('ALIVE', {'bold': True, 'color': ACC}), ('   ·   Road Safety Hackathon 2027 · Theme 1', {'color': MUTED})), size=10)
    text(s, 12.0, 7.0, 0.8, 0.35, f'{n}/{len(SLIDES)}', size=10, color=MUTED, align=PP_ALIGN.RIGHT)
    return s

for n, sl in enumerate(SLIDES, 1):
    k = sl['kind']
    if k == 'title':
        s = base(None, n)
        text(s, 0.8, 1.2, 11, 1.2, (('ARRIVE ', {}), ('ALIVE', {'color': ACC})), size=66, bold=True)
        text(s, 0.8, 2.45, 11, 0.6, sl['subtitle'], size=26, color=INK)
        rect(s, 0.8, 3.35, 11.7, 1.25, fill=SURF, line=ACC)
        text(s, 1.1, 3.45, 11.2, 1.05, sl['hook'], size=22, bold=True, color=ACC, anchor=MSO_ANCHOR.MIDDLE)
        text(s, 0.8, 4.85, 11.5, 1.2, list(sl['meta']), size=15, color=MUTED, spacing=4)
        text(s, 0.8, 6.0, 11.7, 0.8, [((f'{a}:  ', {'bold': True, 'color': ACC}), (b, {})) for a, b in sl['links']], size=15, spacing=2)
    elif k == 'compare':
        s = base(sl['title'], n)
        text(s, 0.6, 1.25, 5.6, 0.45, sl['left_title'], size=15, bold=True, color=MUTED)
        text(s, 6.6, 1.25, 6.1, 0.45, sl['right_title'], size=15, bold=True, color=ACC)
        for i, (a, b) in enumerate(sl['rows']):
            y = 1.75 + i * 1.02
            rect(s, 0.6, y, 5.7, 0.88, fill=PANEL); text(s, 0.8, y, 5.4, 0.88, a, size=15, color=MUTED, anchor=MSO_ANCHOR.MIDDLE)
            text(s, 6.3, y, 0.3, 0.88, '→', size=20, color=ACC, bold=True, anchor=MSO_ANCHOR.MIDDLE)
            rect(s, 6.6, y, 6.1, 0.88, fill=SURF, line=ACC); text(s, 6.8, y, 5.8, 0.88, b, size=15, bold=True, anchor=MSO_ANCHOR.MIDDLE)
    elif k == 'problem':
        s = base(sl['title'], n)
        for i, (v, l) in enumerate(sl['stats']):
            x = 0.6 + i * 3.08
            rect(s, x, 1.3, 2.9, 1.55, fill=SURF)
            text(s, x + 0.2, 1.38, 2.6, 0.8, v, size=34, bold=True, color=[RED, WARN, RED, '60A5FA'][i])
            text(s, x + 0.2, 2.12, 2.6, 0.7, l, size=13, color=MUTED)
        text(s, 0.6, 3.15, 12, 0.4, 'At the pilot site: Nahra / Gwari, Jabalpur', size=16, bold=True, color=ACC)
        bullets(s, 0.6, 3.6, 12.1, 2.9, sl['bullets'], size=17)
        text(s, 0.6, 6.55, 12, 0.35, sl['source'], size=10, color=MUTED)
    elif k == 'loop':
        s = base(sl['title'], n)
        cols = [ACC, '60A5FA', RED]
        for i, (t, who, what) in enumerate(sl['cards']):
            x = 0.6 + i * 4.1
            rect(s, x, 1.35, 3.9, 4.0, fill=SURF, line=cols[i])
            text(s, x + 0.25, 1.5, 3.5, 0.6, t, size=22, bold=True, color=cols[i])
            text(s, x + 0.25, 2.1, 3.5, 0.6, who, size=13, color=MUTED)
            text(s, x + 0.25, 2.75, 3.5, 2.5, what, size=16)
        rect(s, 0.6, 5.6, 12.1, 1.0, fill=PANEL, line=ACC)
        text(s, 0.8, 5.6, 11.7, 1.0, (('↻  ', {'color': ACC, 'size': 24}), (sl['loop'], {})), size=19, bold=True, anchor=MSO_ANCHOR.MIDDLE, align=PP_ALIGN.CENTER)
    elif k == 'shot':
        s = base(sl['title'], n)
        s.shapes.add_picture(os.path.join(IMG, sl['image']), Inches(0.6), Inches(1.3), width=Inches(8.4))
        y = 1.3
        if sl.get('image2'):
            s.shapes.add_picture(os.path.join(IMG, sl['image2']), Inches(9.25), Inches(4.35), width=Inches(3.6))
        bullets(s, 9.2, y, 3.8, 3.0 if sl.get('image2') else 5.2, sl['bullets'], size=14 if sl.get('image2') else 16, spacing=10)
    elif k == 'results':
        s = base(sl['title'], n)
        for i, (h, b) in enumerate(sl['left']):
            y = 1.3 + i * 1.32
            rect(s, 0.6, y, 6.1, 1.18, fill=SURF)
            text(s, 0.8, y + 0.08, 5.8, 1.05, [(h, {'bold': True, 'color': ACC, 'size': 15}), (b, {'size': 13})])
        rows = sl['table']
        tbl = s.shapes.add_table(len(rows), 3, Inches(7.0), Inches(1.3), Inches(5.7), Inches(2.2)).table
        for r, row in enumerate(rows):
            for c, v in enumerate(row):
                cell = tbl.cell(r, c); cell.fill.solid(); cell.fill.fore_color.rgb = rgb(PANEL if r == 0 else SURF)
                cell.text = v; p = cell.text_frame.paragraphs[0]; f = p.runs[0].font
                f.name = FONT; f.size = Pt(13); f.bold = r == 0 or c == 0
                f.color.rgb = rgb(MUTED if r == 0 else (RED if c == 1 else ACC if c == 2 else INK))
        text(s, 7.0, 3.6, 5.7, 0.9, 'Simulation over real OSM geometry. "Heeds alerts" is a modelled driver: shows timing and the closed loop, not human compliance.', size=11, color=MUTED)
        rect(s, 0.6, 5.3, 12.1, 1.35, fill='2A1414', line=RED)
        text(s, 0.8, 5.35, 11.7, 1.25, sl['fails'], size=13, anchor=MSO_ANCHOR.MIDDLE)
    elif k == 'impact':
        s = base(sl['title'], n)
        cols = [ACC, '60A5FA', WARN]
        for i, (h, items) in enumerate(sl['cols']):
            x = 0.6 + i * 4.1
            rect(s, x, 1.3, 3.9, 5.35, fill=SURF, line=cols[i])
            text(s, x + 0.25, 1.42, 3.5, 0.5, h, size=19, bold=True, color=cols[i])
            bullets(s, x + 0.2, 2.0, 3.55, 4.6, items, size=14, dot=cols[i], spacing=9)
    elif k == 'causes':
        s = base(sl['title'], n)
        cols = [WARN, '60A5FA', ACC, RED]
        for i, (h, gap, ans) in enumerate(sl['cards']):
            x, y = 0.6 + (i % 2) * 6.1, 1.3 + (i // 2) * 2.75
            rect(s, x, y, 5.95, 2.6, fill=SURF, line=cols[i])
            text(s, x + 0.25, y + 0.12, 5.5, 0.5, h, size=20, bold=True, color=cols[i])
            text(s, x + 0.25, y + 0.65, 5.5, 1.1, gap, size=14, color=MUTED)
            text(s, x + 0.25, y + 1.75, 5.5, 0.8, (('→  ', {'color': cols[i]}), (ans, {})), size=14, bold=True)
    elif k == 'method':
        s = base(sl['title'], n)
        cols = [ACC, '60A5FA', WARN]
        for i, c in enumerate(sl['cols']):
            x = 0.6 + i * 4.1
            rect(s, x, 1.25, 3.95, 5.45, fill=SURF, line=cols[i])
            text(s, x + 0.22, 1.35, 3.5, 0.45, c['head'], size=18, bold=True, color=cols[i])
            text(s, x + 0.22, 1.8, 3.5, 0.4, c['sub'], size=11, color=MUTED)
            y = 2.3
            for lbl, pts in c.get('bars', []):
                text(s, x + 0.22, y, 2.9, 0.32, lbl, size=11)
                text(s, x + 3.2, y, 0.55, 0.32, str(pts), size=11, bold=True, color=cols[i], align=PP_ALIGN.RIGHT)
                rect(s, x + 0.25, y + 0.33, 3.45, 0.1, fill=PANEL, line=None, shape=MSO_SHAPE.RECTANGLE)
                rect(s, x + 0.25, y + 0.33, 3.45 * pts / 30, 0.1, fill=cols[i], line=None, shape=MSO_SHAPE.RECTANGLE)
                y += 0.6
            if c.get('note'): text(s, x + 0.22, y + 0.05, 3.5, 0.8, c['note'], size=11.5, color=MUTED); y += 0.8
            if c.get('formula'):
                rect(s, x + 0.2, y, 3.55, 0.6, fill=PANEL, line=cols[i])
                text(s, x + 0.25, y, 3.45, 0.6, c['formula'], size=12, bold=True, color=cols[i], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE); y += 0.75
            if c.get('items'): bullets(s, x + 0.18, y, 3.6, 6.6 - y, c['items'], size=12, dot=cols[i], spacing=6)
    elif k == 'timeline':
        s = base(sl['title'], n)
        steps = sl['steps']; w = 12.1 / len(steps)
        rect(s, 0.6 + w / 2, 1.62, 12.1 - w, 0.05, fill=LINE, line=None, shape=MSO_SHAPE.RECTANGLE)
        cc = [RED, WARN, ACC, ACC, '60A5FA', '60A5FA']
        for i, (t, h, d) in enumerate(steps):
            x = 0.6 + i * w
            o = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x + w / 2 - 0.15), Inches(1.5), Inches(0.3), Inches(0.3))
            o.fill.solid(); o.fill.fore_color.rgb = rgb(cc[i]); o.line.fill.background()
            text(s, x + 0.05, 1.9, w - 0.1, 0.45, t, size=18, bold=True, color=cc[i], align=PP_ALIGN.CENTER)
            text(s, x + 0.05, 2.35, w - 0.1, 0.4, h, size=14, bold=True, align=PP_ALIGN.CENTER)
            text(s, x + 0.08, 2.75, w - 0.16, 1.3, d, size=11, color=MUTED, align=PP_ALIGN.CENTER)
        for i, (h, items) in enumerate(sl['cols']):
            x = 0.6 + i * 6.1
            rect(s, x, 4.25, 5.95, 2.45, fill=SURF, line=[ACC, RED][i])
            text(s, x + 0.25, 4.33, 5.5, 0.45, h, size=17, bold=True, color=[ACC, RED][i])
            bullets(s, x + 0.2, 4.85, 5.6, 1.85, items, size=13, dot=[ACC, RED][i], spacing=5)
    elif k == 'arch':
        s = base(sl['title'], n)
        cols = [ACC, 'F1F4EF', '60A5FA']
        for i, (h, items) in enumerate(sl['boxes']):
            x = 0.6 + i * 4.15
            rect(s, x, 1.25, 3.7, 2.45, fill=SURF, line=cols[i])
            text(s, x + 0.2, 1.32, 3.3, 0.45, h, size=18, bold=True, color=cols[i])
            bullets(s, x + 0.15, 1.8, 3.45, 1.9, items, size=12, dot=cols[i], spacing=3)
            if i < 2: text(s, x + 3.7, 2.2, 0.45, 0.5, '⇄', size=24, bold=True, color=ACC, align=PP_ALIGN.CENTER)
        bullets(s, 0.6, 3.9, 12.1, 1.8, sl['bullets'], size=14, spacing=6)
        for i, (h, d) in enumerate(sl['data']):
            x = 0.6 + i * 4.07
            rect(s, x, 5.75, 3.95, 0.95, fill=PANEL, line=[ACC, '60A5FA', WARN][i])
            text(s, x + 0.18, 5.78, 3.65, 0.9, [(h, {'bold': True, 'color': [ACC, '60A5FA', WARN][i], 'size': 13}), (d, {'size': 11.5})])
    elif k == 'team':
        s = base(sl['title'], n)
        for i, (nm, role) in enumerate(sl['team']):
            x = 0.6 + i * 6.1
            rect(s, x, 1.3, 5.95, 1.35, fill=SURF, line=ACC)
            text(s, x + 0.25, 1.4, 5.5, 0.6, nm, size=22, bold=True)
            text(s, x + 0.25, 2.0, 5.5, 0.5, role, size=13, color=MUTED)
        text(s, 0.6, 2.8, 12.1, 0.7, sl['team_note'], size=14, color=MUTED)
        rect(s, 0.6, 3.6, 12.1, 1.75, fill=PANEL, line='60A5FA')
        text(s, 0.85, 3.66, 11.6, 0.4, 'Try it in one minute', size=16, bold=True, color='60A5FA')
        bullets(s, 0.8, 4.08, 11.7, 1.25, sl['try'], size=13, dot='60A5FA', spacing=3)
        text(s, 0.6, 5.55, 12.1, 1.2, [((f'{a}:  ', {'bold': True, 'color': ACC}), (b, {})) for a, b in sl['links']], size=18, spacing=6)
prs.save(os.path.join(ROOT, 'ArriveAlive_PitchDeck.pptx'))

# ---------------------------------------------------------------- HTML deck (for PDF)
E = html.escape
FONTURL = 'file:///' + os.path.abspath(os.path.join(ROOT, '..', 'node_modules', '@fontsource-variable', 'dm-sans', 'files', 'dm-sans-latin-wght-normal.woff2')).replace('\\', '/')
imgurl = lambda f: 'file:///' + os.path.join(IMG, f).replace('\\', '/')
CSS = f"""
@font-face {{ font-family: 'DM Sans'; src: url('{FONTURL}') format('woff2'); font-weight: 100 1000; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
body {{ font-family: 'DM Sans', 'Segoe UI', sans-serif; color: #{INK}; }}
.acc {{ color: #{ACC}; }} .muted {{ color: #{MUTED}; }}
"""
DECK_CSS = CSS + f"""
@page {{ size: 13.333in 7.5in; margin: 0; }}
.slide {{ width: 13.333in; height: 7.5in; background: #{BG}; position: relative; padding: .38in .6in .5in; overflow: hidden; page-break-after: always; border-top: 6px solid #{ACC}; }}
h2 {{ font-size: 30pt; font-weight: 800; letter-spacing: -.02em; margin-bottom: .28in; }}
.foot {{ position: absolute; left: .6in; right: .6in; bottom: .18in; display: flex; justify-content: space-between; font-size: 10pt; color: #{MUTED}; }}
.foot b {{ color: #{INK}; }}
.card {{ background: #{SURF}; border: 1px solid #{LINE}; border-radius: 14px; padding: .18in .22in; }}
ul.b {{ list-style: none; display: grid; gap: .13in; }}
ul.b li {{ padding-left: .3in; position: relative; line-height: 1.32; }}
ul.b li::before {{ content: ''; position: absolute; left: .06in; top: .55em; width: .1in; height: .1in; border-radius: 50%; background: var(--dot, #{ACC}); }}
.grid3 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: .22in; }}
img.shot {{ border-radius: 12px; border: 1px solid #{LINE}; display: block; }}
table {{ border-collapse: collapse; width: 100%; font-size: 13pt; }}
td, th {{ padding: .1in .14in; border: 1px solid #{LINE}; text-align: left; }}
th {{ background: #{PANEL}; color: #{MUTED}; }}
"""
def foot(n): return f'<div class="foot"><span><b>ARRIVE <span class="acc">ALIVE</span></b> &nbsp;·&nbsp; Road Safety Hackathon 2027 · Theme 1</span><span>{n}/{len(SLIDES)}</span></div>'
parts = []
for n, sl in enumerate(SLIDES, 1):
    k, t = sl['kind'], E(sl.get('title', ''))
    if k == 'title':
        body = f"""<div style="padding-top:.75in"><div style="font-size:70pt;font-weight:900;letter-spacing:-.04em;line-height:1">ARRIVE <span class="acc">ALIVE</span></div>
        <div style="font-size:26pt;margin:.18in 0 .4in">{E(sl['subtitle'])}</div>
        <div class="card" style="border-color:#{ACC};font-size:22pt;font-weight:800;color:#{ACC};padding:.28in .3in">{E(sl['hook'])}</div>
        <div class="muted" style="font-size:15pt;margin-top:.32in;line-height:1.6">{'<br>'.join(E(m) for m in sl['meta'])}</div>
        <div style="font-size:15pt;margin-top:.2in;line-height:1.6">{'<br>'.join(f'<b class="acc">{E(a)}:</b>&nbsp; {E(b)}' for a, b in sl['links'])}</div></div>"""
    elif k == 'compare':
        rows = ''.join(f'<div class="card" style="background:#{PANEL};color:#{MUTED}">{E(a)}</div><div class="acc" style="font-size:22pt;font-weight:900;align-self:center">→</div><div class="card" style="border-color:#{ACC};font-weight:700">{E(b)}</div>' for a, b in sl['rows'])
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:1fr .35in 1.08fr;gap:.14in .12in;font-size:15pt;align-items:stretch">
        <div class="muted" style="font-weight:800">{E(sl['left_title'])}</div><div></div><div class="acc" style="font-weight:800">{E(sl['right_title'])}</div>{rows}</div>"""
    elif k == 'problem':
        c = [RED, WARN, RED, '60A5FA']
        stats = ''.join(f'<div class="card"><div style="font-size:34pt;font-weight:900;color:#{c[i]}">{E(v)}</div><div class="muted" style="font-size:13pt">{E(l)}</div></div>' for i, (v, l) in enumerate(sl['stats']))
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.2in">{stats}</div>
        <div class="acc" style="font-size:16pt;font-weight:800;margin:.3in 0 .14in">At the pilot site: Nahra / Gwari, Jabalpur</div>
        <ul class="b" style="font-size:17pt">{''.join(f'<li>{E(b)}</li>' for b in sl['bullets'])}</ul>
        <div class="muted" style="font-size:10pt;position:absolute;bottom:.5in">{E(sl['source'])}</div>"""
    elif k == 'loop':
        c = [ACC, '60A5FA', RED]
        cards = ''.join(f'<div class="card" style="border-color:#{c[i]};min-height:3.95in"><div style="font-size:22pt;font-weight:900;color:#{c[i]}">{E(a)}</div><div class="muted" style="font-size:13pt;margin:.06in 0 .22in">{E(b)}</div><div style="font-size:16pt;line-height:1.4">{E(d)}</div></div>' for i, (a, b, d) in enumerate(sl['cards']))
        body = f"""<h2>{t}</h2><div class="grid3">{cards}</div>
        <div class="card" style="margin-top:.25in;background:#{PANEL};border-color:#{ACC};text-align:center;font-size:19pt;font-weight:800"><span class="acc">↻</span> {E(sl['loop'])}</div>"""
    elif k == 'shot':
        side = f'<ul class="b" style="font-size:{14 if sl.get("image2") else 16}pt">{"".join(f"<li>{E(b)}</li>" for b in sl["bullets"])}</ul>'
        if sl.get('image2'): side += f'<img class="shot" src="{imgurl(sl["image2"])}" style="width:3.6in;margin-top:.25in">'
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:8.4in 1fr;gap:.3in"><img class="shot" src="{imgurl(sl['image'])}" style="width:8.4in">
        <div>{side}</div></div>"""
    elif k == 'results':
        left = ''.join(f'<div class="card" style="margin-bottom:.14in"><div class="acc" style="font-weight:800;font-size:15pt">{E(h)}</div><div style="font-size:13pt;line-height:1.35">{E(b)}</div></div>' for h, b in sl['left'])
        tr = ''.join('<tr>' + ''.join((f'<th>{E(v)}</th>' if r == 0 else f'<td style="font-weight:{700 if c == 0 else 600};color:#{[INK, RED, ACC][c]}">{E(v)}</td>') for c, v in enumerate(row)) + '</tr>' for r, row in enumerate(sl['table']))
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:6.1in 1fr;gap:.3in"><div>{left}</div>
        <div><table>{tr}</table><p class="muted" style="font-size:11pt;margin-top:.14in">Simulation over real OSM geometry. "Heeds alerts" is a modelled driver: it shows timing and the closed loop, not human compliance.</p></div></div>
        <div class="card" style="background:#2A1414;border-color:#{RED};font-size:13pt;line-height:1.4;margin-top:.05in">{E(sl['fails'])}</div>"""
    elif k == 'impact':
        c = [ACC, '60A5FA', WARN]
        cols = ''.join(f'<div class="card" style="border-color:#{c[i]};min-height:5.2in;--dot:#{c[i]}"><div style="font-size:19pt;font-weight:900;color:#{c[i]};margin-bottom:.18in">{E(h)}</div><ul class="b" style="font-size:14pt">{"".join(f"<li>{E(x)}</li>" for x in items)}</ul></div>' for i, (h, items) in enumerate(sl['cols']))
        body = f'<h2>{t}</h2><div class="grid3">{cols}</div>'
    elif k == 'causes':
        c = [WARN, '60A5FA', ACC, RED]
        cards = ''.join(f'<div class="card" style="border-color:#{c[i]};display:flex;flex-direction:column;gap:.1in"><div style="font-size:20pt;font-weight:900;color:#{c[i]}">{E(h)}</div><div class="muted" style="font-size:14pt;line-height:1.38;flex:1">{E(g)}</div><div style="font-size:14pt;font-weight:700;line-height:1.35"><span style="color:#{c[i]}">→</span> {E(a)}</div></div>' for i, (h, g, a) in enumerate(sl['cards']))
        body = f'<h2>{t}</h2><div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:2.6in;gap:.18in">{cards}</div>'
    elif k == 'method':
        c = [ACC, '60A5FA', WARN]
        cols = ''
        for i, col in enumerate(sl['cols']):
            inner = f'<div style="font-size:18pt;font-weight:900;color:#{c[i]}">{E(col["head"])}</div><div class="muted" style="font-size:11pt;margin-bottom:.16in">{E(col["sub"])}</div>'
            for lbl, pts in col.get('bars', []):
                inner += f'<div style="display:flex;justify-content:space-between;font-size:11pt"><span>{E(lbl)}</span><b style="color:#{c[i]}">{pts}</b></div><div style="height:.1in;background:#{PANEL};border-radius:3px;margin:.03in 0 .11in"><div style="height:100%;width:{pts / 30 * 100:.0f}%;background:#{c[i]};border-radius:3px"></div></div>'
            if col.get('note'): inner += f'<div class="muted" style="font-size:11.5pt;margin:.06in 0 .1in">{E(col["note"])}</div>'
            if col.get('formula'): inner += f'<div style="background:#{PANEL};border:1px solid #{c[i]};border-radius:10px;padding:.1in;text-align:center;font-weight:800;color:#{c[i]};font-size:12.5pt;margin-bottom:.16in">{E(col["formula"])}</div>'
            if col.get('items'): inner += f'<ul class="b" style="font-size:12pt;gap:.09in">{"".join(f"<li>{E(x)}</li>" for x in col["items"])}</ul>'
            cols += f'<div class="card" style="border-color:#{c[i]};height:5.4in;--dot:#{c[i]}">{inner}</div>'
        body = f'<h2>{t}</h2><div class="grid3">{cols}</div>'
    elif k == 'timeline':
        cc = [RED, WARN, ACC, ACC, '60A5FA', '60A5FA']
        steps = ''.join(f'<div style="text-align:center;position:relative"><div style="width:.3in;height:.3in;border-radius:50%;background:#{cc[i]};margin:0 auto .12in;position:relative;z-index:1"></div><div style="font-size:18pt;font-weight:900;color:#{cc[i]}">{E(a)}</div><div style="font-size:14pt;font-weight:800;margin:.04in 0">{E(b)}</div><div class="muted" style="font-size:11pt;line-height:1.35;padding:0 .05in">{E(d)}</div></div>' for i, (a, b, d) in enumerate(sl['steps']))
        n_ = len(sl['steps'])
        bc = [ACC, RED]
        cols = ''.join(f'<div class="card" style="border-color:#{bc[i]};--dot:#{bc[i]}"><div style="font-size:17pt;font-weight:900;color:#{bc[i]};margin-bottom:.12in">{E(h)}</div><ul class="b" style="font-size:13pt;gap:.08in">{"".join(f"<li>{E(x)}</li>" for x in items)}</ul></div>' for i, (h, items) in enumerate(sl['cols']))
        body = f"""<h2>{t}</h2><div style="position:relative;display:grid;grid-template-columns:repeat({n_},1fr);height:2.75in">
        <div style="position:absolute;top:.13in;left:{50 / n_:.2f}%;right:{50 / n_:.2f}%;height:.05in;background:#{LINE}"></div>{steps}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:.2in">{cols}</div>"""
    elif k == 'arch':
        c = [ACC, INK, '60A5FA']
        boxes = ''
        for i, (h, items) in enumerate(sl['boxes']):
            boxes += f'<div class="card" style="border-color:#{c[i]};--dot:#{c[i]}"><div style="font-size:18pt;font-weight:900;color:#{c[i]};margin-bottom:.1in">{E(h)}</div><ul class="b" style="font-size:12pt;gap:.05in">{"".join(f"<li>{E(x)}</li>" for x in items)}</ul></div>'
            if i < 2: boxes += '<div class="acc" style="align-self:center;text-align:center;font-size:26pt;font-weight:900">⇄</div>'
        dc = [ACC, '60A5FA', WARN]
        data = ''.join(f'<div class="card" style="background:#{PANEL};border-color:#{dc[i]};padding:.1in .18in"><div style="font-weight:900;color:#{dc[i]};font-size:13pt">{E(h)}</div><div style="font-size:11.5pt">{E(d)}</div></div>' for i, (h, d) in enumerate(sl['data']))
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:1fr .45in 1fr .45in 1fr;height:2.45in">{boxes}</div>
        <ul class="b" style="font-size:14pt;margin:.2in 0 .18in;gap:.08in">{''.join(f'<li>{E(b)}</li>' for b in sl['bullets'])}</ul>
        <div class="grid3" style="gap:.15in">{data}</div>"""
    elif k == 'team':
        team = ''.join(f'<div class="card" style="border-color:#{ACC}"><div style="font-size:22pt;font-weight:800">{E(a)}</div><div class="muted" style="font-size:13pt;margin-top:.06in">{E(b)}</div></div>' for a, b in sl['team'])
        tries = ''.join(f'<li>{E(x)}</li>' for x in sl['try'])
        links = '<br>'.join(f'<b class="acc">{E(a)}:</b>&nbsp; {E(b)}' for a, b in sl['links'])
        body = f"""<h2>{t}</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:.2in">{team}</div>
        <p class="muted" style="font-size:14pt;margin:.18in 0 .2in;line-height:1.4">{E(sl['team_note'])}</p>
        <div class="card" style="background:#{PANEL};border-color:#60A5FA;--dot:#60A5FA"><div style="font-size:16pt;font-weight:900;color:#60A5FA;margin-bottom:.1in">Try it in one minute</div><ul class="b" style="font-size:13pt;gap:.06in">{tries}</ul></div>
        <p style="font-size:18pt;margin-top:.25in;line-height:1.6">{links}</p>"""
    parts.append(f'<section class="slide">{body}{foot(n)}</section>')
open(os.path.join(BUILD, 'deck.html'), 'w', encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><style>{DECK_CSS}</style>{"".join(parts)}')

# ---------------------------------------------------------------- Idea submission: HTML (PDF) + DOCX
IDEA_CSS = CSS + f"""
@page {{ size: A4; margin: 16mm 17mm 16mm; }}
body {{ font-size: 10.6pt; line-height: 1.48; color: #1d2420; }}
.hero {{ background: #{BG}; color: #{INK}; border-radius: 12px; padding: 18px 22px; border-top: 5px solid #{ACC}; margin-bottom: 14px; }}
.hero h1 {{ font-size: 25pt; letter-spacing: -.03em; line-height: 1.05; }}
.hero .sub {{ font-size: 13pt; margin: 4px 0 8px; }}
.hero .meta {{ font-size: 9.5pt; color: #{MUTED}; }}
.hero .tag {{ color: #{ACC}; font-weight: 700; margin-top: 8px; font-size: 10.5pt; }}
h3 {{ font-size: 12.5pt; margin: 13px 0 5px; padding-bottom: 3px; border-bottom: 2px solid #{ACC}; color: #101512; page-break-after: avoid; }}
p {{ margin-bottom: 5px; }}
.shots {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0 4px; page-break-inside: avoid; }}
.shots img {{ width: 100%; border-radius: 6px; border: 1px solid #ccc; }}
.cap {{ font-size: 8.5pt; color: #666; }}
.foot {{ margin-top: 12px; font-size: 8.5pt; color: #666; border-top: 1px solid #ddd; padding-top: 6px; }}
"""
sec = ''.join(f'<h3>{E(h)}</h3>' + ''.join(f'<p>{E(p)}</p>' for p in ps) for h, ps in IDEA)
shots = f"""<div class="shots"><div><img src="{imgurl('portal-overview.png')}"><div class="cap">Vertical 1 · Gram Panchayat Road Safety Desk (risk-ranked roads, hazards, costed action plan)</div></div>
<div><img src="{imgurl('drive-alert.png')}"><div class="cap">Vertical 2 · Driver alerts on real Nahra road geometry</div></div>
<div><img src="{imgurl('emergency.png')}"><div class="cap">Vertical 3 · Emergency golden-hour link after crash detection</div></div>
<div><img src="{imgurl('portal-road.png')}"><div class="cap">Road detail: why the score, hazards workflow, sharp curves with safe speed</div></div></div>"""
team = ' and '.join(n for n, _ in TEAM)
idea_html = f"""<!doctype html><meta charset="utf-8"><style>{IDEA_CSS}</style>
<div class="hero"><h1>ARRIVE <span class="acc">ALIVE</span></h1><div class="sub">{E(SUBTITLE)}: Idea Submission</div>
<div class="meta">Road Safety Hackathon 2027 · IIT Madras · {E(THEME)}<br>{E(SITE)}<br>Team: {E(team)}<br>Live app: <span class="acc">{E(LIVE)}</span> · Code: <span class="acc">{E(REPO)}</span></div>
<div class="tag">{E(TAGLINE)}</div></div>
{sec}{shots}
<div class="foot">Live proof of concept: {E(LIVE)} · Source code and README (setup, architecture, data, results, limitations): {E(REPO)}. Map data © OpenStreetMap contributors (ODbL). National statistics: MoRTH 2024 as quoted in the hackathon brief. Site hazard, crash and telemetry records in the proof of concept are labelled demo values.</div>"""
open(os.path.join(BUILD, 'idea.html'), 'w', encoding='utf8').write(idea_html)

doc = Document()
for s_ in doc.sections: s_.left_margin = s_.right_margin = Cm(2); s_.top_margin = s_.bottom_margin = Cm(1.8)
st = doc.styles['Normal']; st.font.name = 'Calibri'; st.font.size = DPt(10.5)
h = doc.add_paragraph(); r = h.add_run('ARRIVE '); r.bold = True; r.font.size = DPt(26)
r = h.add_run('ALIVE'); r.bold = True; r.font.size = DPt(26); r.font.color.rgb = DRGB(0x5C, 0x8A, 0x12)
p = doc.add_paragraph(); r = p.add_run(SUBTITLE + ': Idea Submission'); r.font.size = DPt(14); r.bold = True
p = doc.add_paragraph(f'Road Safety Hackathon 2027 · IIT Madras · {THEME}\n{SITE}\nTeam: {team}\nLive app: {LIVE}\nCode: {REPO}'); p.runs[0].font.color.rgb = DRGB(0x55, 0x55, 0x55)
p = doc.add_paragraph(); r = p.add_run(TAGLINE); r.italic = True; r.bold = True
for hd, ps in IDEA:
    doc.add_heading(hd, level=2)
    for x in ps: doc.add_paragraph(x)
doc.add_heading('Screenshots (working proof of concept)', level=2)
for f, cap in [('portal-overview.png', 'Vertical 1 · Gram Panchayat Road Safety Desk'), ('drive-alert.png', 'Vertical 2 · Driver alerts on real Nahra road geometry'), ('emergency.png', 'Vertical 3 · Emergency golden-hour link')]:
    doc.add_picture(os.path.join(IMG, f), width=Cm(16.5))
    c = doc.add_paragraph(cap); c.alignment = WD_ALIGN_PARAGRAPH.CENTER; c.runs[0].font.size = DPt(9)
doc.add_paragraph(f'Live proof of concept: {LIVE}. Source code: {REPO}. Map data © OpenStreetMap contributors (ODbL). Site hazard, crash and telemetry records in the proof of concept are labelled demo values.').runs[0].font.size = DPt(9)
doc.save(os.path.join(ROOT, 'ArriveAlive_IdeaSubmission.docx'))
print('built pptx, docx, html')
