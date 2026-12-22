#!/usr/bin/env python3
"""Build public/airport-tz.json: IATA code -> IANA time zone, for airports in public/ports.json.

Source: https://github.com/mwgg/Airports (MIT). Run from the Tailbook folder:
    python3 scripts/build-airport-tz.py
Optional: --src path/to/airports.json to use a downloaded copy instead of fetching.
"""
import argparse, json, urllib.request
from pathlib import Path

URL = 'https://raw.githubusercontent.com/mwgg/Airports/master/airports.json'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src')
    ap.add_argument('--ports', default='public/ports.json')
    ap.add_argument('--out', default='public/airport-tz.json')
    a = ap.parse_args()
    raw = Path(a.src).read_text() if a.src else urllib.request.urlopen(URL, timeout=60).read().decode()
    codes = {p[2] for p in json.loads(Path(a.ports).read_text())}
    zones = {}
    for row in json.loads(raw).values():
        iata, tz = row.get('iata'), row.get('tz')
        if iata in codes and tz and iata not in zones:
            zones[iata] = tz
    Path(a.out).write_text(json.dumps(dict(sorted(zones.items())), separators=(',', ':')))
    print(f'{len(zones)} of {len(codes)} airports have a time zone -> {a.out}')

if __name__ == '__main__':
    main()
