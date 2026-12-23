import { describe, expect, it } from 'vitest'

import { delaySsrScripts } from '../../scripts/delay-ssr-scripts.mjs'

describe('delaySsrScripts', () => {
  it('holds module scripts until after LCP and drops modulepreload hints', () => {
    const html = [
      '<!DOCTYPE html><html><head>',
      '<link rel="modulepreload" href="/assets/entry.js"/>',
      '<link rel="stylesheet" href="/tamagui.css"/>',
      '</head><body>',
      '<p>Paint me</p>',
      '<script type="module" src="/assets/entry.js" async=""></script>',
      '<script type="module" src="/assets/layout.js" id="_R_" async=""></script>',
      '</body></html>',
    ].join('')

    const delayed = delaySsrScripts(html)
    expect(delayed).toContain('Paint me')
    expect(delayed).toContain('/tamagui.css')
    expect(delayed).not.toContain('rel="modulepreload"')
    expect(delayed).not.toContain('<script type="module" src="/assets/entry.js"')
    expect(delayed).toContain('data-she-delay-scripts')
    expect(delayed).toContain('largest-contentful-paint')
    expect(delayed).toContain('setTimeout(function(){po.disconnect();load();},120)')
    expect(delayed).toContain('"/assets/entry.js"')
    expect(delayed).toContain('"/assets/layout.js"')
  })

  it('leaves pages without module scripts unchanged', () => {
    const html = '<html><body><p>Policy</p></body></html>'
    expect(delaySsrScripts(html)).toBe(html)
  })
})
