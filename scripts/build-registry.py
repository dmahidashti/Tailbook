"""Rebuild the offline registration database in public/db from public downloads.

Usage:
  python3 scripts/build-registry.py --src registry-sources --out public/db

Put these files in the --src folder (names are case-insensitive):
  MASTER.txt, ACFTREF.txt, ENGINE.txt, DEREG.txt
      unzipped from the FAA "Aircraft Registration Database" download:
      https://registry.faa.gov/database/ReleasableAircraft.zip
  aircraftDatabase.csv
      the current OpenSky Network aircraft database (shown as "Nov 2024" today):
      https://opensky-network.org/datasets/metadata/aircraftDatabase.csv
  aircraftDatabase-2021-12.csv, aircraftDatabase-2023-06.csv   (optional)
      older OpenSky snapshots used for the "Historical listings" section.

Output: 256 gzip JSON buckets <n>.bin keyed by registration without spaces or
hyphens. Each record is
  [source, reg, manufacturer, model, serial, year, issued, airworthy/first flight,
   cancelled, mode S hex, owner/call sign, engine, ICAO type, other, *history]
source is F (FAA current), D (FAA deregistered) or O (OpenSky). Owners that the
FAA lists as individuals are left out. Writes into a temporary folder first and
only replaces --out when every bucket was written.
"""
import argparse, csv, gzip, json, os, re, shutil, sys, tempfile
from collections import defaultdict
from pathlib import Path

HISTORY = [('2021-12', 'aircraftdatabase-2021-12.csv'), ('2023-06', 'aircraftdatabase-2023-06.csv'), ('air', 'aircraftdatabase.csv')]

def find(src, name, required=True):
    for p in src.iterdir():
        if p.name.lower() == name.lower():
            return p
    if required:
        sys.exit(f'Missing {name} in {src}')
    return None

def rows(path):
    """Yield dicts keyed by header names normalised to upper-case letters and digits."""
    with open(path, newline='', encoding='utf-8-sig', errors='replace') as f:
        reader = csv.reader(f)
        head = [re.sub(r'[^A-Z0-9]', '', h.upper()) for h in next(reader)]
        for r in reader:
            if any(c.strip() for c in r):
                yield {h: (r[i].strip() if i < len(r) else '') for i, h in enumerate(head)}

def get(row, *names):
    for n in names:
        v = row.get(re.sub(r'[^A-Z0-9]', '', n.upper()))
        if v:
            return v
    return ''

def norm(reg):
    return re.sub(r'[\s\-–—]', '', reg.upper())

def bucket(key):
    h = 0
    for c in key:
        h = (31 * h + ord(c)) % 256
    return h

def year_of(v):
    m = re.match(r'(19|20)\d\d', v or '')
    return m.group(0) if m else ''

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--src', required=True, type=Path)
    ap.add_argument('--out', required=True, type=Path)
    a = ap.parse_args()

    ref = {get(r, 'CODE'): (get(r, 'MFR'), get(r, 'MODEL')) for r in rows(find(a.src, 'ACFTREF.txt'))}
    eng = {get(r, 'CODE'): ' '.join(x for x in (get(r, 'MFR'), get(r, 'MODEL')) if x) for r in rows(find(a.src, 'ENGINE.txt'))}

    # OpenSky: current database by hex, and every snapshot by (type code, serial) for history.
    by_hex, history = {}, defaultdict(list)
    osky_rows = []
    for label, name in HISTORY:
        p = find(a.src, name, required=(label == 'air'))
        if not p:
            print(f'Skipping optional {name}', file=sys.stderr)
            continue
        for r in rows(p):
            reg, code, serial = get(r, 'registration'), get(r, 'typecode'), get(r, 'serialnumber')
            if code and serial:
                history[(code.upper(), serial.upper())].append([label, reg, get(r, 'operatoricao')])
            if label == 'air':
                osky_rows.append(r)
                hx = get(r, 'icao24').upper()
                if hx:
                    by_hex[hx] = r

    def past(code, serial):
        if not code or not serial:
            return []
        seen, out = set(), []
        for label, _ in HISTORY:
            for h in history.get((code.upper(), serial.upper()), []):
                if h[0] == label and label not in seen:
                    seen.add(label)
                    out.append(h)
        return out

    db = defaultdict(lambda: defaultdict(list))
    faa_current = set()

    for r in rows(find(a.src, 'MASTER.txt')):
        n = get(r, 'N-NUMBER')
        if not n:
            continue
        reg = 'N' + n
        mfr, model = ref.get(get(r, 'MFR MDL CODE'), ('', ''))
        hx = get(r, 'MODE S CODE HEX').upper()
        o = by_hex.get(hx, {})
        code = get(o, 'typecode')
        serial = get(r, 'SERIAL NUMBER')
        owner = '' if get(r, 'TYPE REGISTRANT') == '1' else get(r, 'NAME')
        rec = ['F', reg, mfr, model, serial, year_of(get(r, 'YEAR MFR')), get(r, 'CERT ISSUE DATE'), get(r, 'AIR WORTH DATE'), '', hx, owner,
               get(o, 'engines') or eng.get(get(r, 'ENG MFR MDL'), ''), code, '', *past(code, serial)]
        db[norm(reg)]['F'].append(rec)
        faa_current.add(norm(reg))

    for r in rows(find(a.src, 'DEREG.txt')):
        n = get(r, 'N-NUMBER')
        if not n:
            continue
        reg = 'N' + n
        mfr, model = ref.get(get(r, 'MFR-MDL-CODE', 'MFR MDL CODE'), ('', ''))
        rec = ['D', reg, mfr, model, get(r, 'SERIAL-NUMBER', 'SERIAL NUMBER'), year_of(get(r, 'YEAR-MFR', 'YEAR MFR')),
               get(r, 'CERT-ISSUE-DATE', 'CERT ISSUE DATE'), get(r, 'AIR-WORTH-DATE', 'AIR WORTH DATE'), get(r, 'CANCEL-DATE', 'CANCEL DATE'),
               '', '', eng.get(get(r, 'ENG-MFR-MDL', 'ENG MFR MDL'), ''), '', get(r, 'EXPORT-COUNTRY', 'EXPORT COUNTRY')]
        db[norm(reg)]['D'].append(rec)

    for r in osky_rows:
        reg = get(r, 'registration').upper()
        key = norm(reg)
        if not re.fullmatch(r'[A-Z0-9]{2,12}', key) or key in faa_current:
            continue
        code, serial = get(r, 'typecode'), get(r, 'serialnumber')
        rec = ['O', reg, get(r, 'manufacturername'), get(r, 'model'), serial, year_of(get(r, 'built')), get(r, 'registered'), get(r, 'firstflightdate'), '',
               get(r, 'icao24').upper(), get(r, 'operatorcallsign') or get(r, 'operatoricao'), get(r, 'engines'), code, get(r, 'testreg'), *past(code, serial)]
        db[key]['O'].append(rec)

    buckets = defaultdict(dict)
    for key, kinds in db.items():
        buckets[bucket(key)][key] = kinds['F'] + kinds['D'] + kinds['O']

    a.out.parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix='.registry-', dir=a.out.parent))
    try:
        for i in range(256):
            with gzip.open(tmp / f'{i}.bin', 'wt', encoding='utf-8') as f:
                json.dump(buckets.get(i, {}), f, separators=(',', ':'), ensure_ascii=False)
        if a.out.exists():
            shutil.rmtree(a.out)
        os.replace(tmp, a.out)
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    print(f'Wrote {len(db):,} registrations to {a.out}. Update the dates in worker/index.html footer to match your downloads.')

if __name__ == '__main__':
    main()
