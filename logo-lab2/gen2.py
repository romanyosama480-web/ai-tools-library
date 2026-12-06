# New mark concepts for EAI World. Palette taken from the live site's tokens:
# logoInk = black 900, logoMark = red 800 (#5C1C14). Wordmark is a real crop of
# the production lockup so the type is exact.
INK = '#111113'
RED = '#5C1C14'
BG = '#F7F7F5'
CARD = '#FFFFFF'
MUTED = '#6B6B64'
LINE = '#E4E4DF'

def svg(inner, px):
    return (f'<svg viewBox="0 0 100 100" width="{px}" height="{px}" '
            f'xmlns="http://www.w3.org/2000/svg">{inner}</svg>')

# ---- the ten concepts -------------------------------------------------------
def c1(ink, red):
    # A monogram: solid triangle with the counter read as a red triangle
    # legs, a black crossbar, and the counter between them filled red
    return (f'<path d="M45 12 L14 92" stroke="{ink}" stroke-width="19" stroke-linecap="butt"/>'
            f'<path d="M55 12 L86 92" stroke="{ink}" stroke-width="19" stroke-linecap="butt"/>'
            f'<path d="M50 20 L68 62 H32 Z" fill="{red}"/>'
            f'<rect x="26" y="62" width="48" height="16" fill="{ink}"/>')

def c2(ink, red):
    # E cut out of a solid rounded square; the bottom arm ends in red
    return (f'<path d="M28 12 H74 Q88 12 88 26 V74 Q88 88 74 88 H28 Q14 88 14 74 V26 Q14 12 28 12 Z" fill="{ink}"/>'
            f'<rect x="34" y="26" width="58" height="11" fill="#fff"/>'
            f'<rect x="34" y="45" width="58" height="11" fill="#fff"/>'
            f'<rect x="34" y="64" width="34" height="11" fill="#fff"/>'
            f'<rect x="70" y="64" width="18" height="11" fill="{red}"/>')

def c3(ink, red):
    # i: a thick bar with a red square dot
    return (f'<rect x="38" y="34" width="24" height="56" rx="8" fill="{ink}"/>'
            f'<rect x="38" y="8" width="24" height="18" rx="7" fill="{red}"/>')

def c4(ink, red):
    # isometric cube: three faces, red on the right
    g = f'stroke="{CARD}" stroke-width="2.2" stroke-linejoin="round"'
    return (f'<path d="M50 8 L90 30 L50 52 L10 30 Z" fill="{ink}" {g}/>'
            f'<path d="M10 34 L50 56 L50 94 L10 72 Z" fill="{ink}" {g}/>'
            f'<path d="M90 34 L50 56 L50 94 L90 72 Z" fill="{red}" {g}/>')

def c5(ink, red):
    # four tiles, staggered down the diagonal so they read as one drifting form
    t = [(14, 14, ink), (46, 14, ink), (14, 46, ink), (46, 46, red)]
    inner = ''.join(f'<rect x="{x}" y="{y}" width="26" height="26" rx="8" fill="{c}"/>' for x, y, c in t)
    return f'<g transform="rotate(45 43 43)">{inner}</g>'

def c6(ink, red):
    # aperture: one disc split into four blades by a cross gap, red blade
    import math
    cx = cy = 50
    r = 42
    blades = []
    cols = [ink, ink, ink, red]
    for i in range(4):
        a0 = math.radians(i * 90 + 4)
        a1 = math.radians((i + 1) * 90 - 4)
        x0, y0 = cx + r * math.cos(a0), cy + r * math.sin(a0)
        x1, y1 = cx + r * math.cos(a1), cy + r * math.sin(a1)
        blades.append(f'<path d="M{cx} {cy} L{x0:.2f} {y0:.2f} A{r} {r} 0 0 1 {x1:.2f} {y1:.2f} Z" fill="{cols[i]}"/>')
    return ''.join(blades)

def c7(ink, red):
    # chevron A: a thick caret sitting on a red crossbar
    return (f'<path d="M14 54 L50 16 L86 54" fill="none" stroke="{ink}" stroke-width="17" stroke-linecap="square" stroke-linejoin="miter"/>'
            f'<rect x="24" y="66" width="52" height="16" rx="4" fill="{red}"/>')

def c8(ink, red):
    # 3x3 lattice, one cell missing, one red
    cells = []
    for iy in range(3):
        for ix in range(3):
            if ix == 1 and iy == 1:
                continue
            c = red if (ix == 2 and iy == 2) else ink
            cells.append(f'<rect x="{10+ix*28}" y="{10+iy*28}" width="22" height="22" rx="4" fill="{c}"/>')
    return ''.join(cells)

def c9(ink, red):
    # rounded square split on the diagonal: ink over red
    return (f'<defs><clipPath id="sq"><rect x="10" y="10" width="80" height="80" rx="20"/></clipPath></defs>'
            f'<g clip-path="url(#sq)">'
            f'<rect x="10" y="10" width="80" height="80" fill="{ink}"/>'
            f'<path d="M10 10 L90 10 L90 90 Z" fill="{red}"/>'
            f'<line x1="8" y1="8" x2="92" y2="92" stroke="{CARD}" stroke-width="7"/>'
            f'</g>')

def c10(ink, red):
    # two shapes: an ink bracket and a red square it holds
    return (f'<path d="M22 12 H78 Q88 12 88 22 V30 H36 V78 Q36 88 26 88 H22 Q12 88 12 78 V22 Q12 12 22 12 Z" fill="{ink}"/>'
            f'<rect x="58" y="58" width="30" height="30" rx="9" fill="{red}"/>')

CONCEPTS = [
    dict(n=1,  name='A monogram, red counter', idea='The A is the mark; its counter is the red shape. One letterform, no tiles.', f=c1),
    dict(n=2,  name='E cut out of a solid square', idea='A solid block with the E carved out of it, the bottom arm closing in red.', f=c2),
    dict(n=3,  name='i mark', idea='The I from EAI: a thick bar under a red square dot. Two shapes, reads at any size.', f=c3),
    dict(n=4,  name='Isometric cube', idea='The four squares become one solid: three faces of a cube, red on the right.', f=c4),
    dict(n=5,  name='Turned cluster', idea='The same four tiles, turned 45 degrees: the grid becomes a diamond of four diamonds.', f=c5),
    dict(n=6,  name='Aperture', idea='One disc cut into four blades by a cross gap, the red blade closing the turn.', f=c6),
    dict(n=7,  name='Chevron A', idea='A as a single caret over a red crossbar. The lightest mark of the ten.', f=c7),
    dict(n=8,  name='Module ring', idea='Eight modules around an empty centre, one of them red: construction, not a logo grid.', f=c8),
    dict(n=9,  name='Split square', idea='One rounded square cut on the diagonal, ink over red. Two colours, one shape.', f=c9),
    dict(n=10, name='Bracket and square', idea='An ink bracket holding a red square. Two elements only, built for 16 px.', f=c10),
]

WORDS_W = 1.3256   # the real wordmark crop's width/height ratio

def lock(concept, mark_px):
    words_h = mark_px * (43 / 44)
    return (f'<div class="lock">{svg(concept["f"](INK, RED), mark_px)}'
            f'<img class="words" src="file:///downloads/wordmark-alpha.png" '
            f'style="height:{words_h:.1f}px;width:{words_h*WORDS_W:.1f}px"></div>')

def card(c):
    sizes = ''.join(f'<div class="sz">{svg(c["f"](INK, RED), px)}<i>{lab}</i></div>'
                    for px, lab in [(44, '44 px header'), (28, '28 px small'), (16, '16 px favicon')])
    return (f'<div class="card"><div class="big">{svg(c["f"](INK, RED), 200)}</div>'
            f'<div class="info">'
            f'<div class="hd"><span class="num">{c["n"]}</span><b>{c["name"]}</b></div>'
            f'<p class="idea">{c["idea"]}</p>'
            f'{lock(c, 44)}'
            f'<div class="sizes">{sizes}</div>'
            f'</div></div>')

CSS = f'''
body{{margin:0;background:{BG};color:#141110;font:15px/1.45 -apple-system,'Segoe UI',Roboto,sans-serif;padding:30px 34px 40px}}
h1{{font-size:22px;margin:0 0 4px;letter-spacing:-.01em}}
.sub{{color:{MUTED};font-size:13px;margin:0 0 20px}}
.card{{display:grid;grid-template-columns:236px 1fr;gap:26px;background:{CARD};border:1px solid {LINE};
  border-radius:16px;padding:20px 24px;margin-bottom:16px;align-items:center}}
.big{{display:flex;align-items:center;justify-content:center;background:{CARD}}}
.info{{min-width:0}}
.hd{{display:flex;align-items:center;gap:10px;margin-bottom:4px}}
.num{{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;
  background:{INK};color:#fff;font-weight:700;font-size:14px;flex:none}}
.hd b{{font-size:17px;letter-spacing:-.01em}}
.idea{{margin:0 0 14px;color:{MUTED};font-size:14px;max-width:52ch}}
.lock{{display:flex;align-items:center;gap:10px;margin-bottom:16px}}
.lock svg{{flex:none}}
.words{{display:block}}
.sizes{{display:flex;align-items:flex-end;gap:26px;border-top:1px solid {LINE};padding-top:12px}}
.sz{{display:flex;flex-direction:column;align-items:center;gap:6px}}
.sz i{{font-style:normal;font-size:11px;color:{MUTED};letter-spacing:.02em}}
'''

def sheet(items, title, sub, out):
    body = ''.join(card(c) for c in items)
    html = (f'<!doctype html><meta charset="utf-8"><title>{title}</title><style>{CSS}</style>'
            f'<h1>{title}</h1><p class="sub">{sub}</p>{body}')
    open(out, 'w').write(html)
    print('written', out)

sheet(CONCEPTS[:5], 'EAI World: new mark concepts 1-5',
      'Ten new marks, not corner changes. Palette and wordmark are the live ones (ink #111113, mark red #5C1C14). '
      'Big mark, then the real lockup, then the mark at header and favicon size.', 'sheet-a.html')
sheet(CONCEPTS[5:], 'EAI World: new mark concepts 6-10',
      'Same rules: live palette, real wordmark, sizes below each concept.', 'sheet-b.html')
