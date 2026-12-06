import importlib.util, sys
spec = importlib.util.spec_from_file_location('g', 'gen2.py')
g = importlib.util.module_from_spec(spec); sys.modules['g'] = g; spec.loader.exec_module(g)
def cell(c, px=96):
    return (f'<div class="c">{g.svg(c["f"](g.INK, g.RED), px)}<span class="n">{c["n"]}</span></div>')
html = f'''<!doctype html><meta charset="utf-8"><style>
body{{margin:0;background:{g.BG};color:#141110;font:15px/1.4 -apple-system,'Segoe UI',Roboto,sans-serif;padding:28px 32px}}
h1{{font-size:20px;margin:0 0 3px}} .sub{{color:{g.MUTED};font-size:13px;margin:0 0 22px}}
.row{{display:flex;gap:0;background:{g.CARD};border:1px solid {g.LINE};border-radius:16px;padding:22px 8px;margin-bottom:16px}}
.c{{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px}}
.n{{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;background:{g.INK};color:#fff;font-size:12px;font-weight:700}}
</style><h1>All ten, side by side</h1><p class="sub">Live palette, no tiles unless the concept is about tiles. Numbers match the two detail sheets.</p>
<div class="row">{''.join(cell(c) for c in g.CONCEPTS[:5])}</div>
<div class="row">{''.join(cell(c) for c in g.CONCEPTS[5:])}</div>'''
open('overview.html','w').write(html); print('overview written')
