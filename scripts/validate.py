#!/usr/bin/env python3
"""Validate data/library-export.json (stdlib only). Exit 1 on errors; warnings never fail."""
import json, re, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "library-export.json"
PRICE = {"Free", "Freemium", "Paid", "Usage-based", "Open source", "Enterprise", "Unknown"}
ARABIC = {"Yes", "Works", "Partial", "No", "Unknown"}
LEVEL = {"full", "partial", "basic", "draft"}
STR_FIELDS = ["name", "category", "url", "price", "arabic", "description", "pro", "con",
              "price_detail", "note", "audience", "source", "doc_level"]

def main():
    errors, warnings = [], []
    doc = json.loads(DATA.read_text(encoding="utf-8"))
    tools, cats = doc.get("tools", []), set(doc.get("categories", []))
    ids, counts = set(), {}
    for i, t in enumerate(tools):
        w = f"id={t.get('id', '?')} ({t.get('name', '?')})"
        if not isinstance(t.get("id"), int): errors.append(f"{w}: id must be int")
        if t.get("id") in ids: errors.append(f"{w}: duplicate id")
        ids.add(t.get("id"))
        for f in STR_FIELDS:
            if not isinstance(t.get(f), str): errors.append(f"{w}: '{f}' must be string")
        for f in ("retired", "fresh"):
            if not isinstance(t.get(f), bool): errors.append(f"{w}: '{f}' must be boolean")
        if not t.get("name"): errors.append(f"{w}: empty name")
        if t.get("category") not in cats: errors.append(f"{w}: unknown category {t.get('category')!r}")
        if t.get("price") not in PRICE: errors.append(f"{w}: bad price {t.get('price')!r}")
        if t.get("arabic") not in ARABIC: errors.append(f"{w}: bad arabic {t.get('arabic')!r}")
        if t.get("doc_level") not in LEVEL: errors.append(f"{w}: bad doc_level")
        u = t.get("url", "")
        if u and not re.match(r"^https://\S+$", u): errors.append(f"{w}: url must be https")
        if not u: warnings.append(f"{w}: no official url")
        if t.get("doc_level") == "draft" and not t.get("note"):
            errors.append(f"{w}: draft entries need a provenance note")
        d = t.get("docs")
        if not (isinstance(d, dict) and set(d) == {"guide", "deep_dive", "company_profile"}):
            errors.append(f"{w}: docs must have guide, deep_dive, company_profile")
        counts[t.get("doc_level")] = counts.get(t.get("doc_level"), 0) + 1
    if doc.get("total") != len(tools): errors.append("total does not match tools length")
    if doc.get("doc_level_counts") != {k: counts.get(k, 0) for k in doc.get("doc_level_counts", {})} :
        warnings.append("doc_level_counts out of date")
    for m in warnings: print("WARNING:", m)
    for m in errors: print("ERROR:", m)
    print(f"Checked {len(tools)} entries: {len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
