import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
function storage(init = {}) {
  const m = new Map(Object.entries(init))
  return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), get tailbookCenter() { return m.get('tailbookCenter') }}
}
const load = (ls = storage()) => loadScript(['public/area-data.js', 'public/sky.js'], {localStorage: ls}).TailbookSky
const center = [26.07, -80.15], now = 1_800_000_000_000
const item = (id, dLat, seenAgo, alt = 30000) => ({id, lat: center[0] + dLat, lon: center[1], seen: now - seenAgo, alt})

test('nearest keeps fresh items within range, sorted by distance', () => {
  const S = load()
  const area = {source: 't', time: now, items: [item('far', 0.5, 0), item('b', 0.1, 0), item('old', 0.01, 121000), item('a', 0.05, 0)]}
  const r = S.nearest(area, center, 15, now)
  assert.deepEqual(Array.from(r, x => x.id), ['a', 'b'])
  assert.ok(Math.abs(r[0].d - 3.45) < 0.1)
})
test('nearest airborneOnly drops ground traffic', () => {
  const S = load()
  const area = {source: 't', time: now, items: [item('g', 0.02, 0, 'ground'), item('a', 0.05, 0)]}
  assert.deepEqual(Array.from(S.nearest(area, center, 15, now, true), x => x.id), ['a'])
})
test('placeLabels drops labels stacked on one point', () => {
  const S = load()
  assert.deepEqual(Array.from(S.placeLabels([{x: 10, y: 10, priority: 0}, {x: 10, y: 10, priority: 1}, {x: 10, y: 10, priority: 2}], {w: 90, h: 14})), [true, false, false])
})
test('placeLabels keeps well separated labels', () => {
  const S = load()
  assert.deepEqual(Array.from(S.placeLabels([{x: 0, y: 0, priority: 0}, {x: 200, y: 0, priority: 1}, {x: 0, y: 100, priority: 2}], {w: 90, h: 14})), [true, true, true])
})
test('placeLabels never keeps overlapping boxes in busy airspace', () => {
  const S = load()
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pts = Array.from({length: 60}, (_, i) => ({x: rnd() * 400, y: rnd() * 300, priority: i}))
  const keep = S.placeLabels(pts, {w: 90, h: 14})
  const kept = pts.filter((_, i) => keep[i])
  assert.ok(kept.length > 0 && kept.length < 60)
  for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) {
    const a = kept[i], b = kept[j]
    assert.ok(!(Math.abs(a.x - b.x) < 90 && Math.abs(a.y - b.y) < 14), 'overlap')
  }
})
test('saved center round-trips', () => {
  const S = load()
  S.saveCenter([26.07, -80.15], 'FLL · Fort Lauderdale')
  const c = S.savedCenter()
  assert.deepEqual([...c.point], [26.07, -80.15]); assert.equal(c.name, 'FLL · Fort Lauderdale')
})
test('corrupt saved center is ignored', () => {
  assert.equal(load(storage({tailbookCenter: '{nope'})).savedCenter(), null)
})
