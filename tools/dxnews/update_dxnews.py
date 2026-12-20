#!/usr/bin/env python3
"""Fetch the latest DARC DX Newsletter (DXNL) into assets/data/.

Issues are plain-text files at
https://www.darc.de/fileadmin/filemounts/referate/dx/Bulletins/DXNL/dxnlNNNN.txt
New issues come out weekly. Starting from the issue we already have, this
tries the next numbers until one is missing.
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "assets" / "data" / "dxnl-latest.txt"
OUT = ROOT / "assets" / "data" / "dxnews.json"
URL = "https://www.darc.de/fileadmin/filemounts/referate/dx/Bulletins/DXNL/dxnl{}.txt"
UA = {"User-Agent": "hamforest.com DX news page (daily)"}


def get(num):
    req = urllib.request.Request(URL.format(num), headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    for enc in ("utf-8", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            pass


def main():
    have = 2540
    if OUT.exists():
        have = json.loads(OUT.read_text())["issue"]
    latest, text, misses, n = None, None, 0, have
    while misses < 3:
        t = get(n)
        if t is None:
            misses += 1
        else:
            latest, text, misses = n, t, 0
        n += 1
    if latest is None:
        sys.exit("no issue found")
    RAW.write_text(text)
    OUT.write_text(json.dumps({"issue": latest, "url": URL.format(latest)}, indent=1) + "\n")
    print("latest issue", latest)


if __name__ == "__main__":
    main()
