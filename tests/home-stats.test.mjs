import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const H = loadScript('public/home-data.js').TailbookHome
const tzOf = () => 'America/New_York'
const now = H.localToEpoch('2026-12-19T12:44', 'America/New_York')
let n = 0
const fl = (day, origin, dest, model, extra = {}) => ({id: 'x' + (++n), origin, dest, model, scheduled: day + 'T08:00', due: day + 'T10:00', departure: '', arrival: '', cancelled: false, tail: '', verified: false, ...extra})
const ctx = (over = {}) => ({tzOf, miles: () => 582, buildYear: null, year: 2026, ...over})
function log(count757) {
  const past = []
  for (let i = 0; i < count757 - 2; i++) past.push(fl('2026-0' + (1 + (i % 9)) + '-1' + (i % 9), 'DTW', 'LAX', 'Boeing 757-300'))
  past.push(fl('2026-11-02', 'FLL', 'ATL', 'Boeing 757-200'))
  const last = fl('2026-12-18', 'ATL', 'FLL', 'Boeing 757-200', {tail: 'N698DL', verified: true, due: '2026-12-18T22:30'})
  return {last, flights: [...past, last]}
}

test('modelFamily groups variants', () => {
  assert.equal(H.modelFamily('Boeing 757-200'), 'Boeing 757')
  assert.equal(H.modelFamily('Airbus A330-900neo'), 'Airbus A330')
  assert.equal(H.modelFamily('Bombardier CRJ900'), 'Bombardier CRJ900')
  assert.equal(H.modelFamily(' Embraer 175 '), 'Embraer 175')
})
test('plain counts follow spec order: route before type', () => {
  const {last, flights} = log(11)
  const s = H.funStats(last, flights, now, ctx())
  assert.deepEqual(Array.from(s, x => [x.kind, x.big]), [['route', '2nd'], ['type', '11th']])
})
test('a 10th flight on a type is a milestone and leads', () => {
  const {last, flights} = log(10)
  assert.equal(H.funStats(last, flights, now, ctx())[0].kind, 'type')
  assert.equal(H.funStats(last, flights, now, ctx())[0].big, '10th')
})
test('first visit to the destination is shown', () => {
  const last = fl('2026-12-18', 'ATL', 'ORK', 'Embraer 190')
  const s = H.funStats(last, [fl('2026-10-01', 'ATL', 'FLL', 'Airbus A321'), last], now, ctx())
  assert.ok(s.some(x => x.kind === 'firstAirport'))
})
test('unknown distance gives no distance stat and no NaN', () => {
  const last = fl('2026-12-18', 'ATL', 'ORK', 'Embraer 190')
  const s = H.funStats(last, [last], now, ctx({miles: () => null}))
  assert.ok(!s.some(x => x.kind === 'distance'))
  assert.ok(s.every(x => !/NaN|undefined/.test(x.big + x.text)))
})
test('cancelled and future flights are not counted', () => {
  const {last, flights} = log(11)
  flights.push(fl('2026-12-01', 'ATL', 'FLL', 'Boeing 757-200', {cancelled: true}))
  flights.push(fl('2027-01-05', 'FLL', 'ATL', 'Boeing 757-200'))
  assert.deepEqual(Array.from(H.funStats(last, flights, now, ctx()), x => x.big), ['2nd', '11th'])
})
test('unverified tail gives no tail or age stat', () => {
  const {last, flights} = log(3)
  last.verified = false
  flights.push(fl('2026-05-05', 'DTW', 'MSP', 'Boeing 757-200', {tail: 'N698DL', verified: true}))
  const s = H.funStats(last, flights, now, ctx({buildYear: 1994}))
  assert.ok(!s.some(x => x.kind === 'tail' || x.kind === 'age'))
})
test('verified repeat tail and old airframe are found', () => {
  const {last, flights} = log(3)
  flights.push(fl('2026-05-05', 'DTW', 'MSP', 'Boeing 757-200', {tail: 'N698DL', verified: true}))
  const s = H.funStats(last, flights, now, ctx({buildYear: 1994}))
  assert.deepEqual(Array.from(s, x => x.kind), ['tail', 'age'])
})
test('stats are deterministic', () => {
  const {last, flights} = log(11)
  assert.deepEqual(H.funStats(last, flights, now, ctx()), H.funStats(last, flights, now, ctx()))
})
test('repeat-tail stat counts only verified matches', () => {
  const {last, flights} = log(3)
  flights.push(fl('2026-05-05', 'DTW', 'MSP', 'Boeing 757-200', {tail: 'N698DL', verified: false}))
  assert.ok(!Array.from(H.funStats(last, flights, now, ctx())).some(x => x.kind === 'tail'))
})
