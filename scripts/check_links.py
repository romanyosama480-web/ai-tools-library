#!/usr/bin/env python3
"""Nightly link check (stdlib only). Writes public/link_report.json and data/link_state.json.

Classes: ok (2xx/3xx) | blocked (401/403/429/503/999: host alive, blocks bots)
         | dead (404/410/DNS failure) | unclear (timeout/SSL/connection).
Nothing is ever removed or edited in library-export.json. Streaks are kept in link_state.json
so a tool is only called suspect after 2 consecutive dead/unclear runs.
Usage: check_links.py [--dry-run]
"""
import argparse, concurrent.futures as cf, json, socket, ssl, time, urllib.error, urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "library-export.json"
REPORT = ROOT / "public" / "link_report.json"
STATE = ROOT / "data" / "link_state.json"
UA = "Mozilla/5.0 (compatible; ai-tools-library-linkcheck/2.0)"
CTX = ssl.create_default_context()
BLOCKED = {401, 403, 429, 503, 999}

def classify_code(c):
    if 200 <= c < 400: return "ok"
    if c in BLOCKED: return "blocked"
    if c in (404, 410): return "dead"
    return "unclear"

def check(url):
    last = ("unclear", None, "unreachable")
    for method in ("HEAD", "GET"):
        req = urllib.request.Request(url, method=method, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=15, context=CTX) as r:
                return classify_code(r.status), r.status, None
        except urllib.error.HTTPError as e:
            last = (classify_code(e.code), e.code, None)
            if method == "HEAD": continue
            return last
        except urllib.error.URLError as e:
            if isinstance(e.reason, socket.gaierror): return "dead", None, "DNS"
            return "unclear", None, type(e.reason).__name__
        except Exception as e:
            return "unclear", None, type(e).__name__
    return last

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    tools = json.loads(DATA.read_text(encoding="utf-8"))["tools"]
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    items = [t for t in tools if t["url"]]
    t0, res = time.time(), {}
    with cf.ThreadPoolExecutor(max_workers=24) as pool:
        futs = {pool.submit(check, t["url"]): t for t in items}
        for f in cf.as_completed(futs):
            t = futs[f]
            try: res[t["id"]] = f.result()
            except Exception as e: res[t["id"]] = ("unclear", None, f"bug:{type(e).__name__}")
    today = date.today().isoformat()
    counts = {"ok": 0, "blocked": 0, "dead": 0, "unclear": 0}
    suspects, newly = [], []
    for t in items:
        cls, code, err = res[t["id"]]
        counts[cls] += 1
        s = state.get(str(t["id"]), {"fails": 0})
        s.update(url=t["url"], last_code=code, last_class=cls, last_checked=today)
        s["fails"] = s["fails"] + 1 if cls in ("dead", "unclear") else 0
        if s["fails"] == 1: newly.append(t["id"])
        if s["fails"] >= 2: suspects.append({"id": t["id"], "name": t["name"], "url": t["url"], "fails": s["fails"], "code": code, "error": err})
        state[str(t["id"])] = s
    report = {"checked_at": today, "total_with_url": len(items), "no_url": len(tools) - len(items),
              "counts": counts, "failing_first_time": newly, "suspects": suspects,
              "duration_seconds": round(time.time() - t0, 1)}
    print(f"{len(items)} links in {report['duration_seconds']}s: {counts}; suspects: {len(suspects)}")
    if not args.dry_run:
        REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        STATE.write_text(json.dumps(state, ensure_ascii=False, indent=0, sort_keys=True) + "\n", encoding="utf-8")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
