import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const H = loadScript('public/home-data.js').TailbookHome
const tzOf = () => 'America/New_York'
const now = H.localToEpoch('2026-12-19T12:00', 'America/New_York')
const table = {DAL: 'Delta Air Lines', KLM: 'KLM Royal Dutch Airlines', ACA: 'Air Canada'}
const dist = {'ATL-FLL': 582, 'AMS-DTW': 3950, 'FLL-YYZ': 1217}
const miles = (a, b) => dist[[a, b].sort().join('-')] ?? null
let n = 0
const fl = (day, airline, origin, dest, extra = {}) => ({id: 'a' + (++n), day, airline, origin, dest, scheduled: day + 'T08:00', due: day + 'T10:00', departure: '', arrival: '', cancelled: false, ...extra})
const log = () => [
  fl('2026-03-01', 'DAL', 'ATL', 'FLL'), fl('2026-06-01', 'DAL', 'FLL', 'ATL'), fl('2026-09-01', 'DAL', 'FLL', 'YYZ'),
  fl('2026-10-01', 'DAL', 'ATL', 'FLL', {cancelled: true}), fl('2027-01-05', 'DAL', 'ATL', 'FLL'),
  fl('2026-11-20', 'KLM', 'AMS', 'DTW'),
  fl('2027-01-14', 'ACA', 'ORD', 'YUL'), fl('2027-01-18', 'ACA', 'YYZ', 'ORD'),
]
const ctx = {tzOf, miles, table}
const rows = fs => Array.from(H.airlineStats(fs, now, ctx))

test('counts flown and booked per airline, skipping cancelled', () => {
  const dal = rows(log()).find(r => r.code === 'DAL')
  assert.equal(dal.flown, 3); assert.equal(dal.booked, 1); assert.equal(dal.name, 'Delta Air Lines')
  assert.equal(dal.miles, 582 + 582 + 1217); assert.equal(dal.first, '2026-03-01'); assert.equal(dal.latest, '2026-09-01')
})
test('top route tie goes to the most recent', () => {
  const fs = [fl('2026-01-01', 'DAL', 'AMS', 'DTW'), fl('2026-02-01', 'DAL', 'ATL', 'FLL')]
  assert.equal(rows(fs)[0].topRoute, 'ATL–FLL')
})
test('booked-only airline has flown 0 and sorts after flown ones', () => {
  const r = rows(log())
  assert.deepEqual(r.map(x => x.code), ['DAL', 'KLM', 'ACA'])
  const aca = r[2]
  assert.equal(aca.flown, 0); assert.equal(aca.booked, 2); assert.equal(aca.first, null); assert.equal(aca.topRoute, null)
})
test('unknown distances count as zero miles', () => {
  const r = rows([fl('2026-05-05', 'KLM', 'XXX', 'YYY')])
  assert.equal(r[0].miles, 0); assert.equal(r[0].longest, null)
})
test('empty airline code groups as Unknown airline', () => {
  const r = rows([fl('2026-05-05', '', 'ATL', 'FLL')])
  assert.equal(r[0].code, ''); assert.equal(r[0].name, 'Unknown airline')
})
test('fun lines: loyal, farthest, booked, newest, never a booked-only loyal', () => {
  const lines = Array.from(H.airlineFunLines(H.airlineStats(log(), now, ctx)), l => l.big + ' ' + l.text)
  assert.ok(lines.length <= 3 && lines.length >= 1)
  assert.match(lines[0], /^3 .*Delta Air Lines/)
  assert.ok(lines.some(l => /KLM/.test(l) && /3,950/.test(l)))
  assert.ok(!lines.some(l => /Air Canada/.test(l) && /loyal/i.test(l)))
  assert.ok(lines.every(l => !/undefined|NaN|null/.test(l)))
})
test('fun lines handle an empty log', () => {
  assert.equal(H.airlineFunLines(H.airlineStats([], now, ctx)).length, 0)
})
