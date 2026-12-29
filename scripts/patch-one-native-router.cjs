#!/usr/bin/env node
/**
 * One's native router hard-navigates with window.location.href when a deploy
 * is marked stale. That reloads the whole app on the next in-app tap. Keep
 * client navigation and skip blocking tab presses on cold preload waterfalls.
 */
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const MARKER = 'sheconomy-spa-no-hard-reload'

const files = [
  {
    file: path.join(root, 'node_modules/one/dist/esm/router/router.native.js'),
    replacements: [
      [
        /if \(isVersionStale\(\)\) \{\s*window\.location\.href = href;\s*return;\s*\}/,
        `// ${MARKER}: keep in-app navigation
  if (false && isVersionStale()) {
    window.location.href = href;
    return;
  }`,
      ],
      [
        /if \(\!\(normalizedPreloadPath in preloadedLoaderData\) && \!\(href in preloadedLoaderData\)\) await preloadRoute\(href, true\);/,
        `// sheconomy-nav-instant: do not await cold preload
if (!(normalizedPreloadPath in preloadedLoaderData) && !(href in preloadedLoaderData)) void preloadRoute(href, true);`,
      ],
    ],
  },
  {
    file: path.join(root, 'node_modules/one/dist/cjs/router/router.native.js'),
    replacements: [
      [
        /if \(\(0, import_skewProtection\.isVersionStale\)\(\)\) \{\s*window\.location\.href = href;\s*return;\s*\}/,
        `// ${MARKER}: keep in-app navigation
  if (false && (0, import_skewProtection.isVersionStale)()) {
    window.location.href = href;
    return;
  }`,
      ],
      [
        /if \(\!\(normalizedPreloadPath in preloadedLoaderData\) && \!\(href in preloadedLoaderData\)\) await preloadRoute\(href, true\);/,
        `// sheconomy-nav-instant: do not await cold preload
if (!(normalizedPreloadPath in preloadedLoaderData) && !(href in preloadedLoaderData)) void preloadRoute(href, true);`,
      ],
    ],
  },
]

let patched = 0
for (const { file, replacements } of files) {
  if (!fs.existsSync(file)) continue
  let current = fs.readFileSync(file, 'utf8')
  if (current.includes(MARKER) && current.includes('sheconomy-nav-instant')) continue
  let next = current
  for (const [pattern, replacement] of replacements) {
    if (!pattern.test(next) && !next.includes(MARKER) && replacement.includes(MARKER)) {
      console.warn('[patch-one-native-router] pattern not found in', path.relative(root, file))
      continue
    }
    next = next.replace(pattern, replacement)
  }
  if (next !== current) {
    fs.writeFileSync(file, next)
    patched += 1
    console.log('[patch-one-native-router] patched', path.relative(root, file))
  }
}

if (patched === 0) {
  console.log('[patch-one-native-router] already applied')
}
