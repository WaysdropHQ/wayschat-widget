// Runs the unit tests (`src/**/*.test.ts`) with node's own test runner.
// esbuild comes with tsup, so this adds no dependency. Usage: npm test
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const found = []
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (e.name.endsWith('.test.ts')) found.push(p)
  }
}
walk(path.join(root, 'src'))
const out = path.join(root, 'node_modules', '.cache', 'wds-tests')
fs.rmSync(out, { recursive: true, force: true })
await build({ entryPoints: found, outdir: out, bundle: true, platform: 'node', format: 'esm', outExtension: { '.js': '.mjs' }, target: 'node20', logLevel: 'error' })
const files = fs.readdirSync(out).filter((f) => f.endsWith('.mjs')).map((f) => path.join(out, f))
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' })
process.exit(r.status ?? 1)
