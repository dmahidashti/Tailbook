import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const S = loadScript(['public/area-data.js', 'public/sky.js'], {localStorage: {getItem: () => null, setItem() {}}}).TailbookSky
const JFK = {latitude: 40.64, longitude: -73.78}, PBI = {latitude: 26.68, longitude: -80.10}, MIA = {latitude: 25.79, longitude: -80.29}
const T = 1_800_000_000_000, min = 60000
const pastPBI = [[T - 5 * min, 26.85, -80.08], [T, 26.25, -80.12]]
test('stale route: descending south past PBI and moving away is not heading to PBI', () => {
  assert.equal(S.routePlausible({lat: 26.25, lon: -80.12, track: 200, alt: 7000, rate: -1200}, JFK, PBI, pastPBI), false)
})
test('pointing away without a track history is not enough to reject', () => {
  assert.equal(S.routePlausible({lat: 26.25, lon: -80.12, track: 200, alt: 7000}, JFK, PBI, []), true)
})
test('departure turning away from its destination near the origin is plausible', () => {
  const trail = [[T - 5 * min, 26.07, -80.15], [T, 26.10, -79.85]]
  assert.equal(S.routePlausible({lat: 26.10, lon: -79.85, track: 90, alt: 6000, rate: 2500}, {latitude: 26.07, longitude: -80.15}, {latitude: 33.94, longitude: -118.41}, trail), true)
})
test('holding 60 km out is plausible', () => {
  const trail = [[T - 6 * min, 27.20, -80.10], [T - 3 * min, 27.25, -80.10], [T, 27.22, -80.10]]
  assert.equal(S.routePlausible({lat: 27.22, lon: -80.10, track: 0, alt: 12000, rate: 0}, JFK, PBI, trail), true)
})
test('downwind leg 35 km out is plausible', () => {
  const trail = [[T - 4 * min, 26.92, -80.10], [T, 26.99, -80.10]]
  assert.equal(S.routePlausible({lat: 26.99, lon: -80.10, track: 0, alt: 4000, rate: -500}, JFK, PBI, trail), true)
})
test('same aircraft is plausible for its real destination MIA', () => {
  assert.equal(S.routePlausible({lat: 26.25, lon: -80.12, track: 200, alt: 7000}, JFK, MIA), true)
})
test('mid-route over the Carolinas heading to PBI is plausible', () => {
  assert.equal(S.routePlausible({lat: 34.5, lon: -77.5, track: 205, alt: 36000}, JFK, PBI), true)
})
test('close to the destination any heading is plausible (approach patterns)', () => {
  assert.equal(S.routePlausible({lat: 26.80, lon: -80.10, track: 20, alt: 3000}, JFK, PBI), true)
})
test('on the ground or with no track there is nothing to judge', () => {
  assert.equal(S.routePlausible({lat: 26.25, lon: -80.12, track: 200, alt: 'ground'}, JFK, PBI), true)
  assert.equal(S.routePlausible({lat: 26.25, lon: -80.12, track: null, alt: 7000}, JFK, PBI), true)
})
test('a long detour from the route is not plausible', () => {
  assert.equal(S.routePlausible({lat: 41.9, lon: -87.9, track: 150, alt: 30000}, JFK, PBI), false)
})
