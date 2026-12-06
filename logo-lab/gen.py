import json, os

INK_LIGHT = '#141110'
RED = '#D93A2F'
BG_LIGHT = '#F7F7F5'
BG_DARK = '#171310'
INK_DARK = '#ECE5DE'

TILES = [(22, 42, 'TL'), (54, 42, 'TR'), (22, 74, 'BL'), (54, 74, 'BR')]
SIZE = 26
GAP = 6

def rr(x, y, w, h, rTL, rTR, rBR, rBL):
    p = [f"M{x+rTL} {y}", f"H{x+w-rTR}"]
    if rTR: p.append(f"A{rTR} {rTR} 0 0 1 {x+w} {y+rTR}")
    p.append(f"V{y+h-rBR}")
    if rBR: p.append(f"A{rBR} {rBR} 0 0 1 {x+w-rBR} {y+h}")
    p.append(f"H{x+rBL}")
    if rBL: p.append(f"A{rBL} {rBL} 0 0 1 {x} {y+h-rBL}")
    p.append(f"V{y+rTL}")
    if rTL: p.append(f"A{rTL} {rTL} 0 0 1 {x+rTL} {y}")
    p.append("Z")
    return " ".join(p)

def corners(pos, outer, inner):
    r = {'TL': inner, 'TR': inner, 'BR': inner, 'BL': inner}
    r[pos] = outer
    return (r['TL'], r['TR'], r['BR'], r['BL'])

OPP = {'TL': 'BR', 'TR': 'BL', 'BL': 'TR', 'BR': 'TL'}

def mark(v, ink):
    """v: outer radius, inner radius, mode, red rotation, gap"""
    tiles = [(22, 42, 'TL'), (54, 42, 'TR'), (22, 74, 'BL'), (54, 74, 'BR')]
    out = []
    for (x, y, pos) in tiles:
        w = h = SIZE
        mode = v.get('mode', 'cluster')
        if mode == 'uniform':
            r = (v['outer'],) * 4
        elif mode == 'inner':
            d = {'TL': 0, 'TR': 0, 'BR': 0, 'BL': 0}
            d[OPP[pos]] = v['inner']
            r = (d['TL'], d['TR'], d['BR'], d['BL'])
        elif mode == 'bottom':
            d = {'TL': 0, 'TR': 0, 'BR': 0, 'BL': 0}
            if pos in ('BL', 'BR'):
                d[pos] = v['outer']
            r = (d['TL'], d['TR'], d['BR'], d['BL'])
        else:
            r = corners(pos, v['outer'], v['inner'])
        fill = RED if pos == 'BR' else ink
        rot = v.get('red_rot', 0) if pos == 'BR' else 0
        extra = f' transform="rotate({rot} {x+w/2} {y+h/2})"' if rot else ''
        out.append(f'<path d="{rr(x,y,w,h,*r)}" fill="{fill}"{extra}/>')
    return "".join(out)

VARIANTS = [
    dict(n=1, name='Current mark', desc='All four corners 7, red tile turned 14 degrees.', outer=7, inner=7, mode='uniform', red_rot=-14),
    dict(n=2, name='One cluster, outer rounded', desc='Outer corners 10, the corners that meet inside are sharp.', outer=10, inner=0, red_rot=0),
    dict(n=3, name='Cluster, red keeps its turn', desc='Same as 2 with the red tile still turned 14 degrees.', outer=10, inner=0, red_rot=-14),
    dict(n=4, name='Merged, thin cross gap', desc='Outer corners 14, gap 3, reads as one tile cut by a cross.', outer=14, inner=0, red_rot=0, gap=3),
    dict(n=5, name='Rounding flipped inside', desc='The corner that faces the middle is rounded, 10; the outside is sharp.', outer=0, inner=10, mode='inner', red_rot=0),
    dict(n=6, name='Soft cluster', desc='Outer 10, inner 3, a cluster that still reads as four tiles.', outer=10, inner=3, red_rot=0),
    dict(n=7, name='Rounded only at the bottom', desc='Bottom outer corners 13, everything above them sharp, so the mark sits on a soft base.', outer=13, inner=0, mode='bottom', red_rot=0),
    dict(n=8, name='Red corner to the middle', desc='Outer 10, inner sharp, red tile turned 45 degrees so a corner points at the centre.', outer=10, inner=0, red_rot=45),
]

def cell(v, ink, bg):
    svg = f'<svg viewBox="16 36 76 76" width="190" height="190" xmlns="http://www.w3.org/2000/svg">{mark(v, ink)}</svg>'
    return f'''<div class="cell"><div class="art">{svg}</div>
      <div class="num">{v['n']}</div><div class="nm">{v['name']}</div><div class="ds">{v['desc']}</div></div>'''

def sheet(ink, bg, fg, sub, title, out):
    cells = "".join(cell(v, ink, bg) for v in VARIANTS)
    html = f'''<!doctype html><meta charset="utf-8"><style>
    body{{margin:0;background:{bg};color:{fg};font:16px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;padding:34px 38px}}
    h1{{font-size:22px;margin:0 0 4px}} .sub{{color:{sub};font-size:14px;margin-bottom:26px}}
    .grid{{display:grid;grid-template-columns:repeat(4,1fr);gap:26px 22px}}
    .cell{{background:rgba(127,127,127,.06);border:1px solid rgba(127,127,127,.18);border-radius:16px;padding:16px 14px 14px}}
    .art{{display:flex;justify-content:center;padding:6px 0 10px}}
    .num{{font-weight:700;font-size:13px;color:{sub}}} .nm{{font-weight:650;font-size:15px;margin:2px 0 3px}} .ds{{font-size:12.5px;color:{sub};line-height:1.4}}
    </style><h1>{title}</h1><div class="sub">The real mark from the repo, colours and lockup unchanged, geometry only. Numbered for his answer.</div>
    <div class="grid">{cells}</div>'''
    open(out, 'w').write(html)

sheet(INK_LIGHT, BG_LIGHT, '#141110', '#6B6B64', 'EAI World mark: corner treatments', 'light.html')
sheet(INK_DARK, BG_DARK, '#ECE5DE', '#A89C91', 'EAI World mark: corner treatments, dark background', 'dark.html')

# zoom: one outer corner and the inner meeting point, at 6x, for variants 1,2,4,5,7
def zoom_svg(v, ink, box, scale, w=260):
    x, y, bw, bh = box
    vb = f'{x} {y} {bw} {bh}'
    return f'<svg viewBox="{vb}" width="{w}" height="{int(w*bh/bw)}" xmlns="http://www.w3.org/2000/svg"><rect x="{x}" y="{y}" width="{bw}" height="{bh}" fill="none"/>{mark(v, ink)}</svg>'

def zoomsheet():
    rows = []
    picks = [VARIANTS[0], VARIANTS[1], VARIANTS[2], VARIANTS[3], VARIANTS[4], VARIANTS[5], VARIANTS[6]]
    for v in picks:
        outer = zoom_svg(v, INK_LIGHT, (12, 32, 20, 20), 12)     # top-left outer corner, centred on (22,42)
        inner = zoom_svg(v, INK_LIGHT, (41, 61, 20, 20), 12)     # the middle, centred on the meeting point (51,71)
        thumb = f'<svg viewBox="16 36 76 76" width="58" height="58" xmlns="http://www.w3.org/2000/svg">{mark(v, INK_LIGHT)}</svg>'
        rows.append(f'<div class="row"><div class="lab"><b>Variant {v["n"]}</b><span>{v["name"]}</span></div>'
                    f'<div class="z">{thumb}</div>'
                    f'<div class="z">{outer}<i>outer corner, 12x</i></div><div class="z">{inner}<i>middle, 12x</i></div></div>')
    html = f'''<!doctype html><meta charset="utf-8"><style>
    body{{margin:0;background:{BG_LIGHT};color:#141110;font:15px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;padding:32px 36px}}
    h1{{font-size:21px;margin:0 0 18px}}
    .row{{display:grid;grid-template-columns:190px 70px 1fr 1fr;gap:22px;align-items:center;padding:14px 0;border-top:1px solid #E2E2DD}}
    .lab b{{display:block;font-size:15px}} .lab span{{color:#6B6B64;font-size:13px}}
    .z{{display:flex;flex-direction:column;align-items:center;gap:4px}} .z i{{font-style:normal;color:#6B6B64;font-size:12px}}
    .z svg{{background:#fff;border:1px solid #E2E2DD;border-radius:10px}}
    </style><h1>Corner detail, 12x</h1>{''.join(rows)}'''
    open('zoom.html','w').write(html)

zoomsheet()
print('written')
