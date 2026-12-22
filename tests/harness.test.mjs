import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {loadScript} from './load.mjs'
test('loadScript runs a classic script and returns its globals', () => {
  const tmp=join(mkdtempSync(join(tmpdir(),'tb-')),'x.js')
  writeFileSync(tmp,'globalThis.X = 1 + 1')
  assert.equal(loadScript(tmp).X, 2)
})
