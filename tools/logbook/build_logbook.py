#!/usr/bin/env python3
"""Build assets/data/logbook.json for the Logbook page.

Input:  a QSO table (CSV, one row per QSO) with the columns
        date,time_utc,call,band,freq_mhz,mode,dxcc,entity,map_id,continent,
        lotw_confirmed,qsl_confirmed,my_call
        and tools/logbook/dxcc_entities.csv (positions for small entities).
Output: totals and counts only. No callsigns, times or frequencies of
        individual QSOs are written, so the log itself stays private.

Usage:  python3 tools/logbook/build_logbook.py qsos.csv "18 Dec 2026"
"""
import csv
import json
import sys
from collections import Counter, OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BANDS = ['160m', '80m', '60m', '40m', '30m', '20m', '17m', '15m', '12m', '10m', '6m', '4m', '2m', '70cm']
CONT = {'EU': 'Europe', 'AS': 'Asia', 'AF': 'Africa', 'NA': 'North America',
        'SA': 'South America', 'OC': 'Oceania', 'AN': 'Antarctica'}


def grp(mode):
    return 'ft8' if mode in ('FT8', 'FT4') else ('ssb' if mode == 'SSB' else 'other')


def main(qso_csv, export_label):
    qsos = list(csv.DictReader(open(qso_csv, newline='', encoding='utf-8')))
    ents_pos = {r['dxcc']: r for r in csv.DictReader(open(Path(__file__).with_name('dxcc_entities.csv'), encoding='utf-8'))}

    by_entity = OrderedDict()
    for q in qsos:
        if not q['dxcc']:
            continue  # maritime mobile and the like: not a DXCC entity
        e = by_entity.setdefault(q['dxcc'], dict(dxcc=int(q['dxcc']), entity=q['entity'], map_id=q['map_id'],
                                                 continent=q['continent'], qsos=0, ft8=0, ssb=0, other=0,
                                                 bands=set(), confirmed=False, first=q['date']))
        e['qsos'] += 1
        e[grp(q['mode'])] += 1
        if q['band']:
            e['bands'].add(q['band'])
        if q['qsl_confirmed'] == 'Y':
            e['confirmed'] = True
        e['first'] = min(e['first'], q['date'])
        e['continent'] = e['continent'] or q['continent']
    entities = []
    for e in by_entity.values():
        e['bands'] = ' '.join(sorted(e['bands'], key=lambda b: BANDS.index(b) if b in BANDS else 99))
        p = ents_pos.get(str(e['dxcc']))
        if p and p['own_polygon'] == '0':
            e['dot'] = [float(p['lon']), float(p['lat'])]
        entities.append(e)
    entities.sort(key=lambda e: (-e['qsos'], e['entity']))

    def split(rows, key):
        out = OrderedDict()
        for q in rows:
            r = out.setdefault(key(q), dict(qsos=0, ft8=0, ssb=0, other=0))
            r['qsos'] += 1
            r[grp(q['mode'])] += 1
        return out

    bands = split(qsos, lambda q: q['band'] or 'No band')
    by_band = [dict(band=b, **v) for b, v in sorted(bands.items(), key=lambda kv: BANDS.index(kv[0]) if kv[0] in BANDS else 99)]

    months = split(qsos, lambda q: q['date'][:7])
    keys = sorted(months)
    by_month = []
    if keys:
        y, m = map(int, keys[0].split('-'))
        ly, lm = map(int, keys[-1].split('-'))
        while (y, m) <= (ly, lm):
            k = f'{y}-{m:02d}'
            by_month.append(dict(month=k, **months.get(k, dict(qsos=0, ft8=0, ssb=0, other=0))))
            m += 1
            if m > 12:
                y, m = y + 1, 1

    by_mode = [dict(mode=k, qsos=v) for k, v in Counter(q['mode'] for q in qsos).most_common()]

    cont = OrderedDict()
    for q in qsos:
        if q['continent'] and q['dxcc']:
            c = cont.setdefault(q['continent'], dict(continent=q['continent'], name=CONT.get(q['continent'], q['continent']), qsos=0, ents=set()))
            c['qsos'] += 1
            c['ents'].add(q['dxcc'])
    by_cont = sorted(({**{k: v for k, v in c.items() if k != 'ents'}, 'entities': len(c['ents'])} for c in cont.values()),
                     key=lambda c: -c['qsos'])

    dates = sorted(q['date'] for q in qsos)
    ft8 = sum(1 for q in qsos if q['mode'] in ('FT8', 'FT4'))
    summary = dict(
        qsos=len(qsos), entities=len(entities), confirmed=sum(e['confirmed'] for e in entities),
        calls=len({q['call'].upper() for q in qsos}), lotw=sum(q['lotw_confirmed'] == 'Y' for q in qsos),
        continents=len({q['continent'] for q in qsos if q['continent']}),
        first=dates[0] if dates else '', last=dates[-1] if dates else '',
        ft8_pct=round(ft8 / len(qsos) * 100) if qsos else 0, export=export_label)

    out = dict(summary=summary, by_entity=entities, by_mode=by_mode, by_cont=by_cont, by_band=by_band, by_month=by_month)
    dest = ROOT / 'assets' / 'data' / 'logbook.json'
    dest.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf-8')
    print(f"Wrote {dest.relative_to(ROOT)}: {summary['qsos']} QSOs, {summary['entities']} entities, {summary['confirmed']} confirmed")


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
