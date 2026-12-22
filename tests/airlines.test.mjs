import test from 'node:test'
import assert from 'node:assert/strict'
import {loadScript} from './load.mjs'
const H = loadScript('public/home-data.js').TailbookHome
const t = {DAL: 'Delta Air Lines', KLM: 'KLM Royal Dutch Airlines'}
test('airlineName maps a known code', () => assert.equal(H.airlineName('DAL', t), 'Delta Air Lines'))
test('airlineName falls back to the code', () => assert.equal(H.airlineName('XYZ', {}), 'XYZ'))
test('airlineName of empty is empty', () => assert.equal(H.airlineName('', {}), ''))
test('airlineFromCallsign reads the ICAO prefix', () => assert.deepEqual({...H.airlineFromCallsign('DAL2210', t)}, {code: 'DAL', name: 'Delta Air Lines'}))
test('N-numbers have no airline', () => assert.equal(H.airlineFromCallsign('N172SP', t), null))
test('unknown prefixes have no airline', () => assert.equal(H.airlineFromCallsign('ABC123', {}), null))
