#!/usr/bin/env node
/**
 * Tamagui native presses run on react-native-gesture-handler. Inside
 * teleported sheets those recognizers intermittently never fire, while the
 * React responder path still sees the touch. Hook the press pipeline so
 * lib/platform/native-press-fallback.ts can deliver those presses.
 *
 * Also drops nested @tamagui/native copies so every package shares one press
 * ownership state.
 */
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const tamagui = path.join(root, 'node_modules/@tamagui')
const MARKER = '__sheconomyNativePress'

if (fs.existsSync(path.join(tamagui, 'native/package.json')) && fs.existsSync(tamagui)) {
  for (const pkg of fs.readdirSync(tamagui)) {
    const nested = path.join(tamagui, pkg, 'node_modules/@tamagui/native')
    if (fs.existsSync(nested)) fs.rmSync(nested, { recursive: true, force: true })
  }
}

for (const format of ['esm', 'cjs']) {
  const file = path.join(tamagui, `web/dist/${format}/eventHandling.native.js`)
  if (!fs.existsSync(file)) continue
  const current = fs.readFileSync(file, 'utf8')
  if (current.includes(MARKER)) continue

  const create = /gestureRef\.current = gh\.createPressGesture\(\{([\s\S]*?)hitSlop: viewProps\.hitSlop\n(\s*)\}\);/
  const claim = /(\w[\w.]*)\.cloneElement\(content, \{\n\s*onStartShouldSetResponder: responderClaim\n\s*\}\);/
  if (!create.test(current) || !claim.test(current)) {
    console.warn('[patch-tamagui-native-press] pattern not found in', path.relative(root, file))
    continue
  }

  const next = current
    .replace(
      create,
      (_, body, indent) =>
        `gestureRef.current = globalThis.${MARKER} ? globalThis.${MARKER}.create(gh, callbacksRef, {${body}hitSlop: viewProps.hitSlop\n${indent}}) : gh.createPressGesture({${body}hitSlop: viewProps.hitSlop\n${indent}});`,
    )
    .replace(
      claim,
      (_, react) =>
        `${react}.cloneElement(content, gesture && gesture.${MARKER} ? gesture.${MARKER}(content.props) : {\n      onStartShouldSetResponder: responderClaim\n    });`,
    )
  fs.writeFileSync(file, next)
}
