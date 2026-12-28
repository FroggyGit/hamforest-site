#!/usr/bin/env python3
"""Build qrz/weather.html, the weather box embedded in the DO1OAH QRZ.com page.

QRZ blocks JavaScript, also inside embedded pages, so the readings have to be
written into the HTML. Source: weather.json in FroggyGit/hamforest-weather-data.

Run hourly by .github/workflows/qrz-weather.yml. Standard library only.

Usage:
  build_weather.py                     # fetch the readings, write the page
  build_weather.py --json weather.json # use a saved file (for testing)
"""
import argparse
import datetime as dt
import json
import time
import urllib.request
from html import escape
from pathlib import Path

URL = "https://raw.githubusercontent.com/FroggyGit/hamforest-weather-data/main/weather.json"
OUT = Path(__file__).resolve().parents[2] / "qrz" / "weather.html"
STALE_S = 60 * 60  # older readings count as "station offline"

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Weather at DO1OAH</title>
<style>
body{{margin:0;padding:0 14px;font:16px/1.4 Arial,Helvetica,sans-serif;color:#1d2420;background:#fff;text-align:center}}
table{{width:100%;border-collapse:collapse;table-layout:fixed}}
td,th{{padding:5px 4px;font-weight:normal}}
.big td{{font-size:28px;font-weight:bold;color:#1f3b2f;padding-bottom:0}}
.sub td{{font-size:14px;color:#5d6a62;padding:0 4px 10px}}
.bands{{font-size:14px;border-top:1px solid #e6e0d2}}
.bands th{{color:#5d6a62}}
.bands th:first-child{{text-align:left}}
.Good{{color:#1c6b3a;font-weight:bold}}.Fair{{color:#80590f;font-weight:bold}}.Poor{{color:#a5321f;font-weight:bold}}
p{{margin:8px 0 0;font-size:13px;color:#5d6a62}}
a{{color:#1f3b2f}}
</style>
</head>
<body>
<table>
<tr class="big"><td>{temp}</td><td>{hum}</td><td>{pres}</td></tr>
<tr class="sub"><td>Temperature</td><td>Humidity</td><td>{trend}</td></tr>
</table>
{bands}
<p>{status} <a href="https://hamforest.com/weather.html" target="_blank" rel="noopener">Charts and live readings</a></p>
</body>
</html>
"""


def trend(wx):
    """Pressure change over the last 3 hours, same rule as assets/js/weather.js."""
    ts, p = wx["last_seen"], wx["now"].get("p")
    past = [r for r in wx.get("history", [])
            if r[3] is not None and ts - 3.5 * 3600 <= r[0] <= ts - 2.5 * 3600]
    if p is None or not past:
        return "Air pressure"
    d = p - past[0][3]
    return "Pressure, " + ("rising" if d >= 1 else "falling" if d <= -1 else "steady")


def bands_table(wx):
    rows = (wx.get("bands") or {}).get("bands") or []
    if not rows:
        return ""
    def cells(i):
        return "".join(f'<td class="{escape(r[i])}">{escape(r[i])}</td>' for r in rows)
    head = "".join(f"<th>{escape(r[0])}</th>" for r in rows)
    return (f'<table class="bands"><tr><th>HF bands</th>{head}</tr>'
            f"<tr><th>Day</th>{cells(1)}</tr><tr><th>Night</th>{cells(2)}</tr></table>")


def build(wx, now):
    n, ts = wx["now"], wx["last_seen"]
    when = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    offline = now - ts > STALE_S
    return PAGE.format(
        temp=f"{n['t']:.1f} °C", hum=f"{n['h']:.0f} %",
        pres=f"{n['p']:.0f} hPa" if n.get("p") is not None else "--",
        trend=trend(wx), bands=bands_table(wx),
        status=f"Station offline, last reading {when}." if offline else f"Measured {when}.")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json")
    a = ap.parse_args()
    if a.json:
        raw = Path(a.json).read_text()
    else:
        with urllib.request.urlopen(f"{URL}?m={int(time.time() // 60)}", timeout=30) as r:
            raw = r.read().decode()
    OUT.write_text(build(json.loads(raw), time.time()), encoding="utf-8")


if __name__ == "__main__":
    main()
