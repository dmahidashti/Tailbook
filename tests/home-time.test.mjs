import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const H = loadScript('public/home-data.js').TailbookHome
test('local to epoch with zone', () => {
  assert.equal(H.localToEpoch('2026-12-18T22:30', 'America/New_York'), Date.UTC(2026,11,19,3,30))
  assert.equal(H.localToEpoch('2027-01-24T12:00', 'Europe/Paris'), Date.UTC(2027,0,24,11,0))
})
test('DST boundary', () => {
  assert.equal(H.localToEpoch('2026-07-01T12:00', 'America/New_York'), Date.UTC(2026,6,1,16,0))
})
test('unknown zone falls back to device parse', () => {
  assert.equal(H.localToEpoch('2026-12-18T22:30', undefined), new Date('2026-12-18T22:30').getTime())
  assert.equal(H.localToEpoch('2026-12-18T22:30', 'Not/AZone'), new Date('2026-12-18T22:30').getTime())
})
test('arrival prefers actual', () => {
  const tz = c => ({FLL:'America/New_York'})[c]
  assert.equal(H.arrivalMs({dest:'FLL', due:'2026-12-18T22:30', arrival:'2026-12-18T22:50'}, tz), Date.UTC(2026,11,19,3,50))
})
test('departure uses origin zone and scheduled time', () => {
  const tz = c => ({YYZ:'America/Toronto'})[c]
  assert.equal(H.departureMs({origin:'YYZ', scheduled:'2027-01-23T22:20', departure:''}, tz), Date.UTC(2027,0,24,3,20))
})
