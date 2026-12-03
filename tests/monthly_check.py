"""Clicks "Download monthly review (PPT)" and checks the deck against an independent count from the data.
Run: python tests/monthly_check.py <repo path> [output.pptx]"""
import json, subprocess, sys, time
from datetime import datetime, timedelta
from pptx import Presentation
from playwright.sync_api import sync_playwright

ROOT = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/sea_monthly_review_check.pptx"
D = json.load(open(ROOT + "/data/details.json"))
asof = (datetime.strptime(D["generated_at"], "%Y-%m-%dT%H:%M:%SZ") + timedelta(hours=7)).strftime("%Y-%m-%d")  # Bangkok date
y, m = int(asof[:4]), int(asof[5:7])
fy0 = y if m >= 4 else y - 1
cur_q = ((m + 8) % 12) // 3
QN = ["AMJ", "JAS", "OND", "JFM"]
val = lambda r: r["year1_total"] if r.get("year1_total") is not None else (r.get("amount") or 0)
SCOPES = [None, "Thailand", "Malaysia", "Philippines"]

def quarters(country):
    ins = lambda r: country is None or r["country"] == country
    out = []
    for q in range(cur_q + 1):
        m0 = 4 + q * 3
        yy, mm = (fy0 + 1, m0 - 12) if m0 > 12 else (fy0, m0)
        start = f"{yy}-{mm:02d}-01"
        em = mm + 3
        end = f"{yy + 1}-{em - 12:02d}-01" if em > 12 else f"{yy}-{em:02d}-01"
        closed = [r for r in D["closures"] if ins(r) and start <= r["close_date"] < end]
        opn = [r for r in D["active"] if q == cur_q and ins(r) and r["stage"] != "On-Hold" and r.get("close_date") and start <= r["close_date"] < end]
        out.append((f"{QN[q]} {yy}", closed, opn))
    return out

fails = []
srv = subprocess.Popen([sys.executable, "-m", "http.server", "8773"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(accept_downloads=True)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8773/index.html"); pg.wait_for_timeout(800)
        with pg.expect_download(timeout=60000) as dl:
            pg.click("#mbr-btn")
        dl.value.save_as(OUT)
        if errs: fails.append(f"page errors: {errs}")
        b.close()
finally:
    srv.terminate()

prs = Presentation(OUT)
print(f"slides: {len(prs.slides)}")
if len(prs.slides) != len(SCOPES): fails.append(f"expected {len(SCOPES)} slides, got {len(prs.slides)}")
for s, country in zip(prs.slides, SCOPES):
    t = []
    for sh in s.shapes:
        if sh.has_text_frame: t.append(sh.text_frame.text)
        if sh.has_table: t += [c.text for row in sh.table.rows for c in row.cells]
    text = "\n".join(t)
    label = country or "SEA overall"
    if f"Closed and expected closures – {label}" not in text: fails.append(f"{label}: title not found")
    for ql, closed, opn in quarters(country):
        total = round(sum(val(r) for r in closed + opn))
        if f"USD {total:,}" not in text: fails.append(f"{label} {ql}: headline USD {total:,} not found")
        for r in closed + opn:
            if len(closed) + len(opn) <= 4 and (r.get("company") or r["deal"]) not in text: fails.append(f"{label} {ql}: {r.get('company') or r['deal']} missing")
    if "On-Hold" in text.replace("On-Hold excluded", ""): fails.append(f"{label}: an On-Hold deal appears")
print(f"Failures: {len(fails)}")
for f in fails: print("  FAIL", f)
