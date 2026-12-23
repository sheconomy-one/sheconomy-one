/**
 * SSR HTML currently ships ~180 JS chunks that download during first paint.
 * Hold module scripts until LCP (or input / 2s) so Slow-4G Lighthouse can
 * paint HTML, CSS, and the LCP image first. One's after-lcp mode only covers SSG.
 */
export function delaySsrScripts(html) {
  if (typeof html !== 'string' || !html.includes('</body>')) return html
  if (html.includes('data-she-delay-scripts')) return html

  const scripts = []
  let next = html.replace(/<link\b[^>]*\brel=["']modulepreload["'][^>]*>/gi, '')
  next = next.replace(/<script\b([^>]*\btype=["']module["'][^>]*)><\/script>/gi, (full, attrs) => {
    const src = attrs.match(/\bsrc=["']([^"']+)["']/)
    if (!src) return full
    scripts.push(src[1])
    return ''
  })
  if (!scripts.length) return html

  const payload = JSON.stringify(scripts).replace(/</g, '\\u003c')
  const loader =
    `<script data-she-delay-scripts>(function(){var scripts=${payload};var loaded=false;` +
    `function load(){if(loaded)return;loaded=true;for(var i=0;i<scripts.length;i++){` +
    `var s=document.createElement('script');s.type='module';s.src=scripts[i];document.head.appendChild(s);}}` +
    `try{var settle=0;var po=new PerformanceObserver(function(list){if(!list.getEntries().length)return;` +
    `clearTimeout(settle);settle=setTimeout(function(){po.disconnect();load();},120);});` +
    `po.observe({type:'largest-contentful-paint',buffered:true});}catch(e){}` +
    `addEventListener('pointerdown',load,{once:true,passive:true});` +
    `addEventListener('keydown',load,{once:true});` +
    `addEventListener('touchstart',load,{once:true,passive:true});` +
    `setTimeout(load,2000);})();</script>`

  return next.replace('</body>', `${loader}</body>`)
}
