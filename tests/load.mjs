import vm from 'node:vm'
import {readFileSync} from 'node:fs'
// Run browser classic scripts in a fresh context and return it, so tests can read their globals.
export function loadScript(paths, globals = {}) {
  const ctx = vm.createContext({...globals})
  for (const p of [].concat(paths)) vm.runInContext(readFileSync(p, 'utf8'), ctx, {filename: p})
  return ctx
}
