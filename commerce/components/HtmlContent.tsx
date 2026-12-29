import { createElement, useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'

import { Paragraph, Text, YStack } from '~/components/ui/chrome'
import { APP_FONT_FAMILY_WEB } from '~/config/fonts'
import { formatListingHtml, htmlToPlainText } from '~/lib/listing-html'
import { openExternalUrl } from '~/lib/platform/openUrl'
import { useAppUi } from '~/lib/theme/useAppUi'

type HtmlContentProps = {
  html: string
  emptyMessage?: string
}

/**
 * Marketplace-readable rich text — Figtree prose, relaxed leading, short paragraphs.
 * Used for PDP description, shop legal copy, and other seller HTML.
 */
export function HtmlContent({
  html,
  emptyMessage = 'No description provided for this listing.',
}: HtmlContentProps) {
  const ui = useAppUi()
  const formatted = formatListingHtml(html)

  if (!formatted) {
    return (
      <Paragraph
        color={ui.textSecondary}
        fontSize={15}
        lineHeight={24}
        fontWeight="400"
        textAlign="justify"
        width="100%"
        maxWidth="100%"
      >
        {emptyMessage}
      </Paragraph>
    )
  }

  if (Platform.OS === 'web') {
    return createElement('div', {
      className: 'listing-html-content sheconomy-prose',
      style: {
        fontFamily: APP_FONT_FAMILY_WEB,
        color: ui.text,
        width: '100%',
        maxWidth: '100%',
        textAlign: 'justify',
        textJustify: 'inter-word',
      },
      dangerouslySetInnerHTML: { __html: formatted },
    })
  }

  return <NativeHtmlContent html={formatted} />
}

const MEASURE_SCRIPT = `(function(){
  var root=document.getElementById('content');
  function report(){
    var h=Math.ceil(root.getBoundingClientRect().height);
    window.ReactNativeWebView.postMessage(String(h));
  }
  report();
  window.addEventListener('load',report);
  if(window.ResizeObserver){new ResizeObserver(report).observe(root);}
  Array.prototype.forEach.call(document.images,function(img){img.addEventListener('load',report);});
  setTimeout(report,300);
})();true;`

function NativeHtmlContent({ html }: { html: string }) {
  const ui = useAppUi()
  const [WebViewComponent, setWebViewComponent] = useState<React.ComponentType<any> | null>(null)
  const [height, setHeight] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    import('react-native-webview')
      .then((module) => {
        if (!cancelled) setWebViewComponent(() => module.WebView)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setFailed(false)
  }, [html])

  const source = useMemo(
    () => ({
      html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"><style>
    html, body { margin: 0; padding: 0; background: transparent; width: 100%; overflow: hidden; }
    body {
      font-family: Figtree, -apple-system, system-ui, sans-serif;
      font-size: 15px;
      line-height: 1.65;
      letter-spacing: -0.01em;
      color: ${ui.text};
      width: 100%;
      max-width: 100%;
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
      overflow-wrap: anywhere;
      -webkit-text-size-adjust: 100%;
      -webkit-font-smoothing: antialiased;
    }
    #content { display: flow-root; }
    p { margin: 0 0 14px; width: 100%; text-align: justify; text-justify: inter-word; }
    p:last-child { margin-bottom: 0; }
    ul, ol { margin: 0 0 14px; padding-left: 1.2rem; box-sizing: border-box; width: 100%; text-align: justify; }
    li { margin: 0 0 8px; line-height: 1.6; text-align: justify; }
    img { max-width: 100%; height: auto; border-radius: 10px; margin: 8px 0 14px; }
    table { max-width: 100%; }
    a { color: ${ui.brand}; }
    h1,h2,h3,h4 { margin: 0 0 10px; line-height: 1.35; font-weight: 700; letter-spacing: -0.02em; text-align: left; }
    strong, b { font-weight: 700; }
  </style></head><body><div id="content">${html}</div></body></html>`,
    }),
    [html, ui.text, ui.brand],
  )

  const fallback = (
    <Text
      color={ui.text}
      fontSize={15}
      lineHeight={24}
      whiteSpace="pre-wrap"
      fontWeight="400"
      textAlign="justify"
      width="100%"
      maxWidth="100%"
    >
      {htmlToPlainText(html)}
    </Text>
  )

  if (!WebViewComponent || failed) return fallback

  const WebView = WebViewComponent
  return (
    <YStack width="100%" position="relative" height={height || undefined}>
      {height ? null : fallback}
      <WebView
        originWhitelist={['*']}
        source={source}
        style={{ backgroundColor: 'transparent' }}
        containerStyle={
          height
            ? undefined
            : { position: 'absolute', top: 0, left: 0, right: 0, height: 200, opacity: 0 }
        }
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        setSupportMultipleWindows={false}
        injectedJavaScript={MEASURE_SCRIPT}
        onMessage={(event: { nativeEvent: { data: string } }) => {
          const next = Number(event.nativeEvent.data)
          if (Number.isFinite(next) && next > 0) setHeight(Math.ceil(next))
        }}
        onShouldStartLoadWithRequest={(request: { url?: string }) => {
          const url = request?.url ?? ''
          if (!url || url.startsWith('about:') || url.startsWith('data:')) return true
          if (/^(https?:|mailto:|tel:)/i.test(url)) void openExternalUrl(url)
          return false
        }}
        onError={() => setFailed(true)}
        onRenderProcessGone={() => setFailed(true)}
        onContentProcessDidTerminate={() => setFailed(true)}
      />
    </YStack>
  )
}
