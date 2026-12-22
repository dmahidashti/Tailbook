# Tailbook

Give me a window seat at the gate and a few hours of flight delays, and
sooner or later I’ll be wondering where every plane on the tarmac is headed.

That’s how Tailbook started. I wanted to look up a plane the moment I
spotted its tail number and keep a private list of my finds.

Tailbook runs on your Mac. You can explore aircraft history, see what’s
flying nearby and keep a personal flight log. The Jet Age design is a nod
to the era of early jet travel.

My plan is to develop this into an iOS app eventually, with a point and identify feature. 

Your recent searches, saved planes and flight log stay on your device.
Tailbook looks up aircraft history locally. To show live flight details,
it sends the tail number to external flight data providers.

## Run it

Install Node.js 22.13 or newer (24 LTS recommended) from https://nodejs.org/.
In Terminal:

    cd path/to/Tailbook
    node local.mjs        # or: npm start

Open http://127.0.0.1:8787 and keep Terminal open. Stop with Control-C.
No `npm install` is needed. The server has no login, so keep it on 127.0.0.1.

## What's in the folder

| Path | What it is |
| --- | --- |
| `local.mjs` | The local server: static files, `/api/log`, `/api/flight`, `/api/nearby` |
| `worker/` | Request handlers and the page shell (`index.html`) |
| `public/` | The app itself (plain JS/CSS), Leaflet maps, airports list |
| `public/home.js`, `home.css`, `home-data.js` | The Home view and its flight/stat logic |
| `public/sky.js` | Nearby-aircraft fetching and drawing shared by Home and Nearby |
| `public/airlines.json`, `airlines.js` | Airline names by ICAO code (used everywhere a flight appears) |
| `public/theme.css` | The Jet Age look shared by every view |
| `public/airport-tz.json` | Airport time zones, so log times (airport-local) compare correctly |
| `tests/` | Automated tests (`npm test`, Node's built-in runner, synthetic data only) |
| `public/db/` | Offline registration database (FAA + OpenSky snapshot) |
| `schema/flight_versions.sql` | Table used by the flight log |
| `scripts/build-registry.py` | Rebuilds `public/db` from fresh FAA/OpenSky downloads |
| `bts.py` | Proposes verified tails for US flights from public BTS data |
| `MAINTENANCE.md` | How tails get verified and how to post research results |

## Example flights and local data

On first launch Tailbook loads three fictional flights per year from 2022
through 2027 from `examples.json`. The 2027 flights are sample bookings.
Use `node local.mjs --empty` on the first launch to start with an empty log.
Neither option replaces an existing database.

The local log lives in `tailbook-local.sqlite`. Back it up with the server
stopped or use **My flights → Download backup**. Keep exports and backups
outside the repository. CSV imports merge with any existing examples.

## Home

The app opens on **Home**. The Tailbook name always brings you back.

- **Overhead now**: live aircraft within 15 miles of your last center (shared
  with Nearby). The first time, it asks for your location; if you decline, type
  an airport code. **Retro / Real** switches the map style and is remembered.
- **Last flight**: shown for 48 hours after arrival, with two fun stats picked
  from your flown records (cancelled and future flights never count).
- **In the air**: replaces Next flight while a flight is between departure and
  arrival, with time to landing and the live position when the tail is known.
- **Refresh** updates the map now; tap a plane or a list row for its details
  and a link to its aircraft history.
- **Next flight**: your next scheduled flight, or "No upcoming flight is being
  tracked." An aircraft assigned in advance is labeled "expected".

## Flight log

- **Import Flighty CSV** merges a Flighty export. Records missing from the
  export are kept.
- **Edit / Resolve** on any flight lets you set the registration, mark it
  confirmed, add a source link and a note, or choose between conflicting
  registrations. Your edits survive later imports.
- Status: *Verified* (confirmed tail), *Review* (tail known, not confirmed),
  *Missing* (no tail), *Scheduled* (not flown yet), *Cancelled*.

## Refreshing the registration database

The lookup uses saved snapshots (FAA Dec 17 2026, OpenSky Nov 2024). To refresh:

1. Download and unzip https://registry.faa.gov/database/ReleasableAircraft.zip,
   and download https://opensky-network.org/datasets/metadata/aircraftDatabase.csv.
   Put `MASTER.txt`, `ACFTREF.txt`, `ENGINE.txt`, `DEREG.txt` and
   `aircraftDatabase.csv` in a folder named `registry-sources/`.
2. Run `python3 scripts/build-registry.py --src registry-sources --out public/db`.
3. Update the snapshot dates in the footer of `worker/index.html`.

## Your airlines

My flights has a **Your airlines** table (flown, booked, miles, first and
latest flight, top route) with a few fun facts. Booked flights never count as
flown.

## Refreshing airline names

`python3 scripts/build-airlines.py` rebuilds `public/airlines.json` from the
OpenFlights airline list (ODbL). Use `--src airlines.dat` for a downloaded copy.

## Refreshing airport time zones

`python3 scripts/build-airport-tz.py` rebuilds `public/airport-tz.json` from
the MIT-licensed [mwgg/Airports](https://github.com/mwgg/Airports) list for the
airports in `public/ports.json`. Use `--src airports.json` for a downloaded copy.

## Tests

    npm test        # logic tests
    npm run check   # syntax check of every script

## Live data

Live positions, routes and map tiles come from adsb.lol, adsb.fi, OpenSky,
AvioADSB, ADSBdb and OpenStreetMap and need an internet connection. When none
of them has a current signal for an aircraft, the Flight details panel shows
the last position this browser saved and the time of the latest check.

## Airline schedules (optional)

With an AeroDataBox key, the Registration panel shows the aircraft's flight
from the airline schedule (origin, destination, status and times) instead of
guessing from the callsign. Without a key, or when the free allowance runs
out, it falls back to the callsign listing from ADSBdb and says when that
listing doesn't fit where the aircraft is actually flying.

Save the key outside the project so it never syncs or reaches git:

    mkdir -p ~/.config/tailbook
    read -rs "KEY?AeroDataBox key: "; printf '{"aerodatabox":{"key":"%s","via":"rapidapi"}}\n' "$KEY" > ~/.config/tailbook/secrets.json; unset KEY
    chmod 600 ~/.config/tailbook/secrets.json

Use `"via":"apimarket"` if the key came from API.market. A
`tailbook-secrets.json` in the project folder also works and is git-ignored.
The key is read by the local server only and is never sent to the browser.
Each aircraft is looked up at most once every 10 minutes, and after a refusal
(allowance used up or a bad key) the app waits 30 minutes before trying again.
