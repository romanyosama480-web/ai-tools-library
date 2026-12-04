#!/usr/bin/env python3
"""Build the standalone app's static catalogue from the File project's data files.

Source of truth stays /downloads/ailib/src/data/*.ts so both builds show the same library.
Run:  python3 scripts/gen_data.py
Out:  public/tools.json, public/categories.json
"""
import json
import pathlib
import re
import sys
import datetime

SRC = pathlib.Path(__file__).resolve().parents[2] / 'ailib' / 'src' / 'data'
OUT = pathlib.Path(__file__).resolve().parents[1] / 'public'
OUT.mkdir(parents=True, exist_ok=True)


def array_slice(text: str, marker: str) -> str:
    i = text.index(marker) + len(marker)
    j = text.index('];', i)
    return text[i:j + 1]


def records(text: str, marker: str = None):
    """Decode every {"id": ...} record in the file, one at a time."""
    dec = json.JSONDecoder()
    out = []
    pos = 0
    while True:
        i = text.find('{"id": ', pos)
        if i < 0:
            break
        try:
            obj, end = dec.raw_decode(text[i:])
            out.append(obj)
            pos = i + end
        except json.JSONDecodeError:
            nxt = text.find('{"id": ', i + 1)
            raw = text[i:nxt if nxt > 0 else len(text)]
            def grab(field, default=''):
                m = re.search(r'"%s": "((?:[^"\\]|\\.)*)"' % field, raw)
                return json.loads('"%s"' % m.group(1)) if m else default
            out.append({
                'id': int(re.search(r'"id": (\d+)', raw).group(1)),
                'n': grab('n'), 'c': grab('c'), 'u': grab('u'),
                'p': grab('p'), 'a': grab('a'), 'd': grab('d'),
            })
            pos = i + len(raw)
    return out


def main() -> int:
    tools_ts = (SRC / 'tools.ts').read_text()
    auto_ts = (SRC / 'auto.ts').read_text()
    meta_ts = (SRC / 'meta.ts').read_text()

    raw = records(tools_ts) + records(auto_ts)

    tools = []
    for r in raw:
        tools.append({
            'id': int(r['id']),
            'n': r.get('n', ''),
            'c': r.get('c', ''),
            'u': r.get('u', ''),
            'p': r.get('p', 'Unknown'),
            'a': r.get('a', 'Unknown'),
            'd': r.get('d', ''),
        })

    ids = [t['id'] for t in tools]
    if len(ids) != len(set(ids)):
        print('duplicate ids in source data, aborting')
        return 1

    # categories: key + Arabic title; the key itself is the English name
    cats = []
    for m in re.finditer(r"key:\s*'([^']+)',\s*ar:\s*'([^']*)'", meta_ts):
        cats.append({'key': m.group(1), 'ar': m.group(2), 'en': m.group(1)})

    (OUT / 'tools.json').write_text(json.dumps(tools, ensure_ascii=False, indent=0))
    (OUT / 'categories.json').write_text(json.dumps({
        'builtAt': datetime.date.today().isoformat(),
        'cats': cats,
    }, ensure_ascii=False, indent=0))

    print(f'tools: {len(tools)}  categories: {len(cats)}  -> {OUT}')
    missing = [t['id'] for t in tools if t['c'] not in {c['key'] for c in cats}]
    if missing:
        print(f'warning: {len(missing)} tools in unknown categories: {missing[:5]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
