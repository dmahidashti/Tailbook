#!/usr/bin/env python3
"""Build public/airlines.json: ICAO airline code -> name, from OpenFlights airlines.dat (ODbL).

Run from the Tailbook folder:
    python3 scripts/build-airlines.py
Optional: --src path/to/airlines.dat to use a downloaded copy instead of fetching.
"""
import argparse, csv, io, json, urllib.request
from pathlib import Path

# Codes reassigned since the OpenFlights list was last updated.
OVERRIDES = {'OCN': 'Discover Airlines'}

URL = 'https://raw.githubusercontent.com/jpatokal/openflights/master/data/airlines.dat'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src')
    ap.add_argument('--out', default='public/airlines.json')
    a = ap.parse_args()
    raw = Path(a.src).read_text(encoding='utf-8') if a.src else urllib.request.urlopen(URL, timeout=60).read().decode('utf-8')
    names, active = {}, {}
    # Columns: id, name, alias, IATA, ICAO, callsign, country, active
    for row in csv.reader(io.StringIO(raw)):
        if len(row) < 8:
            continue
        name, icao, is_active = row[1].strip(), row[4].strip().upper(), row[7].strip() == 'Y'
        if len(icao) != 3 or not icao.isalpha() or not name or name == '\\N':
            continue
        if icao not in names or (is_active and not active[icao]):
            names[icao], active[icao] = name, is_active
    names.update(OVERRIDES)
    Path(a.out).write_text(json.dumps(dict(sorted(names.items())), ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(names)} airline codes -> {a.out}')

if __name__ == '__main__':
    main()
