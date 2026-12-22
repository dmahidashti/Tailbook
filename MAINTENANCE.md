# Verifying tails

The flight log stores each leg's aircraft registration ("tail"). Tails can be
set three ways:

1. **By hand:** use Edit in My flights.
2. **From BTS data (US domestic flights):** with the server running,

       curl -s http://127.0.0.1:8787/api/log | python3 bts.py > bts-proposal.json

   Review `bts-proposal.json` and drop any ambiguous rows. Then post it:

       curl -s -H 'Content-Type: application/json' --data @bts-proposal.json http://127.0.0.1:8787/api/log

   Months that BTS hasn't published yet are skipped. Run it again later.
3. **From other research:** post an `action: "research"` request (format below).

## API

`GET /api/log` returns `{version, updated, flights}`. `GET /api/log?backup`
returns every stored version.

Every `POST /api/log` needs `Content-Type: application/json` and the current
`version`. If someone changed the log in the meantime you get **409**. Re-read
the log and try again.

- `{"action":"import","version":N,"csv":"<Flighty CSV text>"}`
- `{"action":"edit","version":N,"id":"<flight id>","tail":"N501DN","verified":true,"source":"https://…","note":"…"}`
  An empty `tail` clears it. `source` is optional and must be https.
- `{"action":"research","version":N,"rows":[…]}`. Each row copies
  `id, day, flight, origin, dest` from the leg and adds `tail`, `source` (https
  link), `note` (dated evidence: times, type, operating flight, any
  discrepancies) and `verified` (boolean). For legs that are still scheduled,
  add `completed: true` only for a verified, landed service. A tail that differs
  from the stored one is recorded as a conflict and never overwrites it.

## Evidence rules for research

- Use dated, completed flight records (Flightradar24, Plane Finder, airline or
  BTS data). Never use estimates or pre-departure assignments, and never make up
  gate times.
- Mark `verified` only when the flown aircraft matches uniquely and its times
  agree with the gate times (airborne interval inside gate times, or both within
  25 minutes).
- A verified leg records aircraft movement. It doesn't prove you boarded.
