// Bundles the harness page (esbuild ships with tsup; no new dependency).
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, '.out')
fs.rmSync(out, { recursive: true, force: true })
await build({
  entryPoints: [path.join(here, 'harness.tsx')],
  outdir: out,
  bundle: true,
  format: 'esm',
  splitting: true,
  jsx: 'automatic',
  target: 'es2020',
  minify: false,
  sourcemap: true,
})
fs.copyFileSync(path.join(here, 'index.html'), path.join(out, 'index.html'))
console.log('harness built')
