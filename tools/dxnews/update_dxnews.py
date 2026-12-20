#!/usr/bin/env python3
"""Build assets/data/dxnews.json from the latest DARC DX Newsletter (DXNL).

The DARC DX committee publishes the DXNL weekly as a plain-text file:
https://www.darc.de/fileadmin/filemounts/referate/dx/Bulletins/DXNL/dxnlNNNN.txt
Starting from the issue already in dxnews.json, this tries the next numbers
until a few in a row are missing, then parses the newest issue it found.
It runs daily from .github/workflows/dxnews.yml; the JSON only changes (and
gets committed) when a new issue, or a corrected one, appears.

The text is laid out as sections with "=====" underlines. Inside the news
sections an entry starts at column 0 ("9L, SIERRA LEONE:") and its text is
indented below it. Calendar and QSL routes are fixed-width tables.

Usage:
  update_dxnews.py                 # fetch from darc.de, write the JSON
  update_dxnews.py --file x.txt    # parse a saved issue (for testing)
Standard library only.
"""
import argparse
import datetime as dt
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "data" / "dxnews.json"
URL = "https://www.darc.de/fileadmin/filemounts/referate/dx/Bulletins/DXNL/dxnl{}.txt"
ARCHIVE = "https://www.darc.de/der-club/referate/dx/en/dxnl/"
UA = {"User-Agent": "hamforest.com DX news page (daily check)"}
FIRST_GUESS = 2541  # used only when dxnews.json does not exist yet

NEWS_SECTIONS = {"dx activities": "activities", "iota": "iota", "dx news": "news"}
TITLE_RE = re.compile(r"DXNL\s+(\d+)\s*-\s*(.+)")
CAL_RE = re.compile(r"^(\S*)\s*-\s*(\S*)\s+(\S+)\s+(\d+)(\*?)\s*$")
QSL_RE = re.compile(r"^(\S+)\s+via\s+(.+?)\s*$")


def get(num):
    req = urllib.request.Request(URL.format(num), headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            data = r.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


def split_sections(lines):
    """Return (header_lines, [(title, lines)]) using '====' underlines."""
    heads = [i - 1 for i in range(1, len(lines))
             if re.fullmatch(r"=+", lines[i].strip()) and lines[i - 1].strip()]
    header = lines[: heads[0]] if heads else lines
    out = []
    for n, h in enumerate(heads):
        end = heads[n + 1] if n + 1 < len(heads) else len(lines)
        out.append((lines[h].strip().rstrip(":"), lines[h + 2: end]))
    return header, out


def paragraphs(lines):
    block = []
    for line in lines + [""]:
        if line.strip():
            block.append(line)
        elif block:
            yield block
            block = []


def nice(name):
    """SIERRA LEONE -> Sierra Leone, MADAGASCAR'S -> Madagascar's."""
    return re.sub(r"[A-Za-z]+('[A-Za-z]+)?", lambda m: m.group(0).capitalize(), name.lower())


def parse_entries(lines):
    """News entries: a heading at column 0 ending in ':' and indented text."""
    entries, notes = [], []
    for block in paragraphs(lines):
        first = block[0]
        if first.startswith(" "):  # stray indented text, glue to previous
            if entries:
                entries[-1]["text"] += " " + " ".join(l.strip() for l in block)
            continue
        if ":" not in first:
            notes.append(" ".join(l.strip() for l in block))
            continue
        head, rest = first.split(":", 1)
        body = " ".join([rest.strip()] + [l.strip() for l in block[1:]]).strip()
        e = {"head": head.strip(), "text": re.sub(r"\s+", " ", body)}
        m = re.match(r"^([A-Z]{2}-\d{3}[A-Z]?);\s*(.+)$", e["head"])
        if m:
            e["iota"], e["head"] = m.group(1), m.group(2)
        m = re.match(r"^([^,]{1,12}),\s*(.+)$", e["head"])
        if m and m.group(2).isupper():
            e["prefix"], e["head"] = m.group(1), nice(m.group(2))
        entries.append(e)
    return entries, notes


def parse_calendar(lines):
    rows = []
    for line in lines:
        m = CAL_RE.match(line.strip())
        if m and not line.lower().startswith("start"):
            rows.append({"start": m.group(1), "end": m.group(2), "call": m.group(3),
                         "dxnl": int(m.group(4)), "new": bool(m.group(5))})
    return rows


def parse_qsl(lines):
    rows = []
    for line in lines:
        m = QSL_RE.match(line.strip())
        if m:
            rows.append([m.group(1), re.sub(r"\s+", " ", m.group(2))])
    return rows


def parse(text, issue):
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    header, sections = split_sections(lines)
    hdr = " ".join(l.strip() for l in header)
    m = TITLE_RE.search(hdr)
    date = m.group(2).strip() if m else ""
    date = re.split(r"\s{2,}|DX Newsletter", date)[0].strip()
    iso = ""
    try:
        iso = dt.datetime.strptime(date, "%B %d, %Y").date().isoformat()
    except ValueError:
        pass
    editor = re.search(r"Editor:\s*([^()]+?)\s*(\(|$)", hdr)
    data = {
        "issue": issue,
        "date": date,
        "date_iso": iso,
        "editor": editor.group(1).strip() if editor else "",
        "url": URL.format(issue),
        "archive": ARCHIVE,
        "fetched": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "activities": [], "iota": [], "news": [], "iota_qrgs": [],
        "calendar": [], "qsl": [], "thanks": "",
    }
    for title, body in sections:
        key = title.lower()
        if key in NEWS_SECTIONS:
            entries, notes = parse_entries(body)
            data[NEWS_SECTIONS[key]] = entries
            if key == "iota":
                data["iota_qrgs"] = [n for n in notes if re.match(r"^(CW|SSB|IOTA QRGs)", n)]
        elif key.startswith("calendar"):
            data["calendar"] = parse_calendar(body)
        elif key.startswith("qsl"):
            data["qsl"] = parse_qsl(body)
    m = re.search(r"Thanks for contributing[^:]*:\s*\n(.+?)\n\s*\n", "\n".join(lines), re.S)
    if m:
        data["thanks"] = re.sub(r"\s+", " ", m.group(1)).strip()
    # IOTA QRG lines come as separate lines inside one paragraph; keep unique.
    qrgs = []
    for n in data["iota_qrgs"]:
        for part in re.split(r"\s(?=(?:CW|SSB):)", n.replace("IOTA QRGs", "").strip()):
            if part and part not in qrgs:
                qrgs.append(part)
    data["iota_qrgs"] = qrgs
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", help="parse a saved DXNL text file instead of fetching")
    ap.add_argument("--issue", type=int, default=0, help="issue number for --file")
    args = ap.parse_args()

    if args.file:
        text = Path(args.file).read_bytes().decode("utf-8", errors="replace")
        issue = args.issue or int(re.search(r"DXNL\s+(\d+)", text).group(1))
    else:
        have = FIRST_GUESS
        if OUT.exists():
            have = json.loads(OUT.read_text()).get("issue", FIRST_GUESS)
        issue, text, misses, n = None, None, 0, have
        while misses < 3:
            t = get(n)
            if t is None:
                misses += 1
            else:
                issue, text, misses = n, t, 0
            n += 1
        if issue is None:
            sys.exit(f"No DXNL found from issue {have} on")

    data = parse(text, issue)
    if not data["activities"] and not data["news"]:
        sys.exit("Parsed no news entries; the layout may have changed. Not overwriting.")
    if OUT.exists():  # keep the old fetch time if nothing else changed
        old = json.loads(OUT.read_text())
        if {**old, "fetched": ""} == {**data, "fetched": ""}:
            print(f"DXNL {issue} unchanged")
            return
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    print(f"DXNL {issue} ({data['date']}): {len(data['activities'])} activities, "
          f"{len(data['iota'])} IOTA, {len(data['news'])} news, "
          f"{len(data['calendar'])} calendar, {len(data['qsl'])} QSL routes")


if __name__ == "__main__":
    main()
