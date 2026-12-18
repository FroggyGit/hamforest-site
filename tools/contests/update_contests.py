#!/usr/bin/env python3
"""Build assets/data/contests.json from the DARC contest calendar.

The DARC publishes one page per month at
https://www.darc.de/der-club/referate/conteste/ct-kalender/MMYYYY/
Each page is a table laid out in weeks: a header row with seven dates
("Mo 07.12.26" ... "So 13.12.26"), then rows of contest cells, then a
separator row of "xxxx". A contest that runs over several days is one cell
with colspan, written like "22:00 < ARRL 160m Contest > 16:00".

Run weekly by .github/workflows/contests.yml. Standard library only.

Usage:
  update_contests.py                      # fetch from darc.de, write the JSON
  update_contests.py --html page.html     # parse a saved page (for testing)
  update_contests.py --start 2026-12-21   # pick the week's first day
"""
import argparse
import datetime as dt
import json
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

BASE_URL = "https://www.darc.de/der-club/referate/conteste/ct-kalender/{:02d}{:04d}/"
OUT = Path(__file__).resolve().parents[2] / "assets" / "data" / "contests.json"
DAYS = 7  # how many days the homepage shows

DATE_RE = re.compile(r"^(Mo|Di|Mi|Do|Fr|Sa|So)\s+(\d{1,2})\.(\d{1,2})\.(\d{2})$")
SPAN_RE = re.compile(r"^(\d{1,2}:\d{2})\s*<\s*(.+?)\s*>\s*(\d{1,2}:\d{2})$")
VHF_RE = re.compile(r"MHz|GHz|µW|\b(2|1\.25)m\b|cm\b|>1", re.I)
RANGE_RE = re.compile(r"^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$")


class TableParser(HTMLParser):
    """Collect the rows of the first calendar table as lists of cells.

    Each cell is a dict: lines (text split at <br>), colspan, href, red.
    """

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables = []
        self.depth = 0
        self.row = None
        self.cell = None
        self.red_stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table":
            self.depth += 1
            if self.depth == 1:
                self.tables.append([])
        if self.depth != 1:
            return
        if tag == "tr":
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = {"text": "", "colspan": int(a.get("colspan") or 1), "href": None, "red": False}
        elif self.cell is not None:
            if tag == "br":
                self.cell["text"] += "\n"
            elif tag == "a" and a.get("href") and not self.cell["href"]:
                self.cell["href"] = a["href"]
            style = (a.get("style") or "").replace(" ", "").lower()
            if "color:red" in style or "color:#ff0000" in style:
                self.cell["red"] = True

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "table":
            self.depth -= 1
            return
        if self.depth != 1:
            return
        if tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(self.cell)
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.tables[-1].append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell["text"] += data


def clean(s):
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def parse_date(text):
    m = DATE_RE.match(clean(text))
    if not m:
        return None
    return dt.date(2000 + int(m.group(4)), int(m.group(3)), int(m.group(2)))


def hhmm(day, t):
    h, m = (int(x) for x in t.split(":"))
    if h == 24:  # "00:00 - 24:00"
        return dt.datetime.combine(day + dt.timedelta(days=1), dt.time(0, m))
    return dt.datetime.combine(day, dt.time(h, m))


def parse_cell(cell, days):
    """Turn one table cell into a contest dict, or None if it's empty."""
    lines = [clean(l) for l in cell["text"].split("\n")]
    lines = [l for l in lines if l]
    if not lines or not days or not any(days):
        return None
    first_day, last_day = days[0], days[-1]
    if first_day is None:
        return None
    head = lines[0]
    m = SPAN_RE.match(head)
    if m:
        start_t, name, end_t = m.groups()
        info = lines[1:]
        start = hhmm(first_day, start_t)
        end = hhmm(last_day or first_day, end_t)
    else:
        m = RANGE_RE.match(head)
        if not m or len(lines) < 2:
            return None
        start_t, end_t = m.groups()
        name, info = lines[1], lines[2:]
        start = hhmm(first_day, start_t)
        end = hhmm(first_day, end_t)
        if end <= start:  # runs past midnight
            end += dt.timedelta(days=1)
    tags = re.findall(r"\[([^\]]*)\]", " ".join(info))
    tags = [clean(t) for t in tags if clean(t)]
    mode = tags[0] if tags else ""
    band = tags[1] if len(tags) > 1 else ""
    # A few cells write the band first ("[160m] [CW]")
    if re.search(r"\d", mode) and not re.search(r"\d", band) and band:
        mode, band = band, mode
    extra = tags[2:]
    return {
        "name": name.strip(),
        "start": start.strftime("%Y-%m-%dT%H:%MZ"),
        "end": end.strftime("%Y-%m-%dT%H:%MZ"),
        "mode": mode.replace("alle", "all"),
        "band": band,
        # DARC colours VHF/UHF contests red; the band text is the fallback
        "vhf": bool(cell["red"]) or bool(VHF_RE.search(band)),
        "darc": any(t in ("CMC", "CMO", "CMC/CMO", "KW", "UKW") for t in extra)
        or "DARC" in name,
        "url": cell["href"] if cell["href"] and cell["href"].startswith("http") else None,
    }


def parse_month(page_html, year, month):
    """All contests on a month page whose first day falls in that month."""
    p = TableParser()
    p.feed(page_html)
    table = next((t for t in p.tables if any(parse_date(c["text"]) for r in t for c in r)), None)
    if table is None:
        raise ValueError("no calendar table found")
    out = []
    dates = None
    for row in table:
        texts = [clean(c["text"]) for c in row]
        row_dates = [parse_date(t) for t in texts]
        if sum(d is not None for d in row_dates) >= 5:
            dates = row_dates
            continue
        if dates is None or all(t.startswith("xxx") or not t for t in texts):
            continue
        col = 0
        for cell in row:
            span = cell["colspan"]
            days = dates[col:col + span]
            col += span
            c = parse_cell(cell, days)
            if c and days[0] and days[0].year == year and days[0].month == month:
                out.append(c)
    return out


def fetch(year, month):
    url = BASE_URL.format(month, year)
    req = urllib.request.Request(url, headers={"User-Agent": "hamforest.com contest calendar (weekly)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace"), url


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--start", help="first day of the window, YYYY-MM-DD (default: today UTC)")
    ap.add_argument("--html", help="parse this saved month page instead of fetching")
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args()

    start = dt.date.fromisoformat(args.start) if args.start else dt.datetime.now(dt.timezone.utc).date()
    end = start + dt.timedelta(days=DAYS)
    win_start = dt.datetime.combine(start, dt.time(0, 0))
    win_end = dt.datetime.combine(end, dt.time(0, 0))

    months = []
    d = start - dt.timedelta(days=7)  # catch long contests that started last month
    while d <= end:
        if (d.year, d.month) not in months:
            months.append((d.year, d.month))
        d += dt.timedelta(days=1)

    contests, sources = [], []
    for y, m in months:
        if args.html:
            page, url = Path(args.html).read_text(encoding="utf-8"), args.html
        else:
            try:
                page, url = fetch(y, m)
            except Exception as e:  # next month's page may not exist yet
                print(f"warning: {y}-{m:02d}: {e}", file=sys.stderr)
                continue
        try:
            found = parse_month(page, y, m)
        except ValueError as e:
            print(f"warning: {y}-{m:02d}: {e}", file=sys.stderr)
            continue
        contests += found
        sources.append(url)

    def overlaps(c):
        s = dt.datetime.strptime(c["start"], "%Y-%m-%dT%H:%MZ")
        e = dt.datetime.strptime(c["end"], "%Y-%m-%dT%H:%MZ")
        return e > win_start and s < win_end

    seen, week = set(), []
    for c in sorted(filter(overlaps, contests), key=lambda c: (c["start"], c["name"])):
        key = (c["start"], c["name"], c["band"])
        if key not in seen:
            seen.add(key)
            week.append(c)

    if not sources:
        sys.exit("error: could not read any calendar page; keeping the old file")

    data = {
        "updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "from": start.isoformat(),
        "to": (end - dt.timedelta(days=1)).isoformat(),
        "source": sources[0] if not args.html else BASE_URL.format(start.month, start.year),
        "contests": week,
    }
    Path(args.out).write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(week)} contests {data['from']} .. {data['to']} -> {args.out}")


if __name__ == "__main__":
    main()
