import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const H = loadScript('public/home-data.js').TailbookHome
const tz = () => 'America/New_York'
const NY = (s) => H.localToEpoch(s, 'America/New_York')
let n = 0
const f = (scheduled, due, extra = {}) => ({id: 'f' + (++n), origin: 'ATL', dest: 'FLL', scheduled, due, departure: '', arrival: '', cancelled: false, ...extra})
const now = NY('2026-12-19T12:44')

test('empty log picks nothing', () => {
  const r = H.pickFlights([], now, tz)
  assert.equal(r.last, null); assert.equal(r.inAir, null); assert.equal(r.next, null)
})
test('flight landed 14 hours ago is last', () => {
  const a = f('2026-12-18T20:35', '2026-12-18T22:44')
  const r = H.pickFlights([a], now, tz)
  assert.equal(r.last.id, a.id); assert.equal(r.lastArrived, NY('2026-12-18T22:44'))
})
test('flight landed 49 hours ago is not shown', () => {
  assert.equal(H.pickFlights([f('2026-12-17T09:00', '2026-12-17T11:44')], now, tz).last, null)
})
test('cancelled most-recent flight is skipped', () => {
  const ok = f('2026-12-18T08:00', '2026-12-18T10:00')
  const gone = f('2026-12-18T20:35', '2026-12-18T22:30', {cancelled: true})
  assert.equal(H.pickFlights([ok, gone], now, tz).last.id, ok.id)
})
test('flight in progress is inAir and next is the following one', () => {
  const air = f('2026-12-19T11:44', '2026-12-19T13:44')
  const later = f('2026-12-21T19:35', '2026-12-21T22:55')
  const r = H.pickFlights([later, air], now, tz)
  assert.equal(r.inAir.id, air.id); assert.equal(r.next.id, later.id)
})
test('next is the earliest future flight', () => {
  const a = f('2027-01-10T20:05', '2027-01-10T20:38'), b = f('2026-12-21T19:35', '2026-12-21T22:55')
  const r = H.pickFlights([a, b], now, tz)
  assert.equal(r.next.id, b.id); assert.equal(r.nextDeparts, NY('2026-12-21T19:35'))
})
test('no future flights means no next', () => {
  assert.equal(H.pickFlights([f('2026-12-18T20:35', '2026-12-18T22:30')], now, tz).next, null)
})
test('actual arrival overrides due for the 48 hour window', () => {
  const a = f('2026-12-17T10:00', '2026-12-17T12:34', {arrival: '2026-12-17T12:54'})
  assert.equal(H.pickFlights([a], now, tz).last.id, a.id)
})
test('record with no arrival time is never in the air or last', () => {
  const broken = f('2026-12-19T09:00', '')
  const later = f('2026-12-21T19:35', '2026-12-21T22:55')
  const r = H.pickFlights([broken, later], now, tz)
  assert.equal(r.inAir, null); assert.equal(r.last, null); assert.equal(r.next.id, later.id)
})
