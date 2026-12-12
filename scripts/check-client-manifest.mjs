// After `next build`: make sure every page's client components made it into
// that page's client reference manifest. A Next.js bundling bug once left the
// typing page out, so every book page failed with "Could not find the module
// ... in the React Client Manifest". Failing the build here keeps a broken
// build from going live (Vercel keeps serving the last good deployment).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'

const root = process.cwd()
const appDir = join(root, 'src', 'app')
const serverApp = join(root, '.next', 'server', 'app')

function* pages(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) yield* pages(p)
    else if (name === 'page.tsx' || name === 'page.ts') yield p
  }
}

const isClient = (file) => /^\s*['"]use client['"]/.test(readFileSync(file, 'utf8'))
const resolveLocal = (from, spec) => {
  const base = spec.startsWith('@/') ? join(root, 'src', spec.slice(2)) : resolve(dirname(from), spec)
  for (const ext of ['', '.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const f = base + ext
    if (existsSync(f) && statSync(f).isFile()) return f
  }
  return null
}

const problems = []
let checked = 0
for (const page of pages(appDir)) {
  if (isClient(page)) continue // a client page is its own entry
  const route = relative(appDir, dirname(page))
  const manifestFile = join(serverApp, route, 'page_client-reference-manifest.js')
  if (!existsSync(manifestFile)) continue // static or not built as a page
  const manifest = readFileSync(manifestFile, 'utf8')
  const src = readFileSync(page, 'utf8')
  for (const m of src.matchAll(/^import\s+[^'"]+\s+from\s+['"]([^'"]+)['"]/gm)) {
    const spec = m[1]
    if (!spec.startsWith('.') && !spec.startsWith('@/')) continue
    const file = resolveLocal(page, spec)
    if (!file || !isClient(file)) continue
    checked++
    // Manifest keys are absolute paths of the client modules
    if (!manifest.includes(JSON.stringify(file).slice(1, -1)) && !manifest.includes(relative(root, file))) {
      problems.push(`${relative(root, page)} imports ${relative(root, file)}, but it is missing from the client manifest`)
    }
  }
}

if (problems.length) {
  console.error('\n✖ Client manifest check failed (these pages would crash when loaded):')
  for (const p of problems) console.error('  - ' + p)
  process.exit(1)
}
console.log(`✓ Client manifest check: ${checked} client components found in their pages' manifests`)
