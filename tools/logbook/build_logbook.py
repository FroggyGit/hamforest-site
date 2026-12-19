#!/usr/bin/env python3
"""Build assets/data/logbook.json for the Logbook page.

Input:  an ADIF export of the whole log from RUMlogNG, plus two tables here:
        dxcc_entities.csv (names, map country, positions of small entities)
        iota_groups.csv   (IOTA group names and DXCC entities, from iota-world.org)
Output: totals and counts only. No callsigns, times or frequencies of
        individual QSOs are written, so the log itself stays private.

IOTA references are counted only when the reference is in iota_groups.csv and
the QSO's DXCC entity belongs to that group. Everything else is listed as
skipped, so it can be fixed in the log (or a new group added to the table).

Usage:  python3 tools/logbook/build_logbook.py "all log.adif" "18 Dec 2026"
"""
import csv
import json
import re
import sys
from collections import Counter, OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BANDS = ['160m', '80m', '60m', '40m', '30m', '20m', '17m', '15m', '12m', '10m', '6m', '4m', '2m', '70cm']
CONT = {'EU': 'Europe', 'AS': 'Asia', 'AF': 'Africa', 'NA': 'North America',
        'SA': 'South America', 'OC': 'Oceania', 'AN': 'Antarctica'}


def grp(mode):
    return 'ft8' if mode in ('FT8', 'FT4') else ('ssb' if mode == 'SSB' else 'other')


def read_adif(path):
    text = open(path, encoding='utf-8', errors='replace').read()
    body = re.split(r'<eoh>', text, flags=re.I)[-1]
    out = []
    for rec in re.split(r'<eor>', body, flags=re.I):
        d = {}
        for m in re.finditer(r'<([A-Za-z0-9_]+):(\d+)(?::[^>]*)?>', rec):
            d[m.group(1).upper()] = rec[m.end():m.end() + int(m.group(2))].strip()
        if d.get('CALL'):
            out.append(d)
    return out


def table(name):
    return list(csv.DictReader(open(Path(__file__).with_name(name), encoding='utf-8')))


def main(adif_path, export_label):
    ents_pos = {r['dxcc']: r for r in table('dxcc_entities.csv')}
    iota_ref = {r['refno']: r for r in table('iota_groups.csv')}
    qsos, missing = [], set()
    for a in read_adif(adif_path):
        dxcc = a.get('DXCC', '')
        dxcc = '' if dxcc in ('', '0') else str(int(dxcc))
        if dxcc and dxcc not in ents_pos:
            missing.add(dxcc)
        mode = a.get('MODE', '')
        if a.get('SUBMODE') in ('FT4',):
            mode = a['SUBMODE']
        d = a.get('QSO_DATE', '')
        qsos.append(dict(
            date=f'{d[:4]}-{d[4:6]}-{d[6:8]}', call=a['CALL'], band=a.get('BAND', '').lower(), mode=mode,
            dxcc=dxcc, entity=ents_pos.get(dxcc, {}).get('entity', ''), map_id=ents_pos.get(dxcc, {}).get('map_id', ''),
            continent=a.get('CONT', ''), lotw_confirmed=a.get('LOTW_QSL_RCVD', 'N'),
            qsl_confirmed='Y' if 'Y' in (a.get('LOTW_QSL_RCVD'), a.get('QSL_RCVD'), a.get('EQSL_QSL_RCVD')) else 'N',
            iota=a.get('IOTA', '').upper()))
    if missing:
        sys.exit('Add these DXCC codes to dxcc_entities.csv first: ' + ', '.join(sorted(missing, key=int)))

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
        continents=len({q['continent'] for q in qsos if q['continent'] and q['dxcc']}),
        first=dates[0] if dates else '', last=dates[-1] if dates else '',
        ft8_pct=round(ft8 / len(qsos) * 100) if qsos else 0, export=export_label)

    # IOTA
    groups, skipped = OrderedDict(), []
    for q in sorted(qsos, key=lambda q: q['date']):
        ref = q['iota']
        if not ref:
            continue
        g = iota_ref.get(ref)
        if not g or q['dxcc'] not in g['dxcc'].split():
            skipped.append(q)
            continue
        e = groups.setdefault(ref, dict(ref=ref, name=g['name'], entity=q['entity'], qsos=0, confirmed=False,
                                        first=q['date'], dot=[float(g['lon']), float(g['lat'])]))
        e['qsos'] += 1
        e['confirmed'] = e['confirmed'] or q['qsl_confirmed'] == 'Y'
    by_iota = sorted(groups.values(), key=lambda g: g['ref'])
    iota_conts = Counter(g['ref'][:2] for g in by_iota)
    iota = dict(groups=len(by_iota), confirmed=sum(g['confirmed'] for g in by_iota),
                qsos=sum(g['qsos'] for g in by_iota), skipped=len(skipped),
                continents=[dict(continent=c, name=CONT.get(c, c), groups=n) for c, n in iota_conts.most_common()])
    for q in skipped:
        why = 'unknown reference' if q['iota'] not in iota_ref else f"DXCC {q['dxcc'] or '-'} is not in {q['iota']}"
        print(f"  IOTA skipped: {q['date']} {q['call']} {q['iota']} ({why})")

    out = dict(summary=summary, iota=iota, by_iota=by_iota, by_entity=entities, by_mode=by_mode, by_cont=by_cont, by_band=by_band, by_month=by_month)
    dest = ROOT / 'assets' / 'data' / 'logbook.json'
    dest.write_text(json.dumps(out, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf-8')
    print(f"Wrote {dest.relative_to(ROOT)}: {summary['qsos']} QSOs, {summary['entities']} entities, {summary['confirmed']} confirmed")


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
