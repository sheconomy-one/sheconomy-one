import { useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'
import { WebView } from 'react-native-webview'

import { AppBottomSheet } from '~/components/ui/BottomSheet'
import {
  Button,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import {
  getCurrentPosition,
  reverseGeocode,
  useOptionalUserLocation,
  type LatLng,
  type ResolvedAddress,
} from '~/lib/location'
import { useAppUi } from '~/lib/theme/useAppUi'

type MapAddressPickerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialCoords?: LatLng | null
  onConfirm: (address: ResolvedAddress) => void
}

function buildMapHtml(coords: LatLng) {
  // Lightweight OpenStreetMap tile map. The pin stays centred and the user pans the map.
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <style>
    html, body { margin:0; height:100%; width:100%; overflow:hidden; background:#e8e4e6; user-select:none; -webkit-user-select:none; }
    #map { position:absolute; inset:0; overflow:hidden; touch-action:none; cursor:grab; }
    #tiles { position:absolute; left:0; top:0; }
    #tiles img { position:absolute; width:256px; height:256px; pointer-events:none; }
    #pin { position:absolute; left:50%; top:50%; transform:translate(-50%,-100%); font-size:34px; line-height:1; z-index:2; pointer-events:none; }
    #zoom { position:absolute; right:10px; top:10px; z-index:3; display:flex; flex-direction:column; gap:6px; }
    #zoom button { width:36px; height:36px; border:0; border-radius:10px; background:#fff; color:#1a0a12; font-size:20px; box-shadow:0 1px 4px rgba(0,0,0,.25); cursor:pointer; }
    #hint { position:absolute; left:10px; right:10px; bottom:22px; z-index:2; pointer-events:none; background:rgba(255,255,255,.92); padding:8px 10px; border-radius:10px; font:13px/1.35 -apple-system,BlinkMacSystemFont,sans-serif; color:#1a0a12; }
    #credit { position:absolute; right:0; bottom:0; z-index:2; pointer-events:none; background:rgba(255,255,255,.8); padding:1px 5px; font:10px -apple-system,sans-serif; color:#333; }
  </style>
</head>
<body>
  <div id="map"><div id="tiles"></div></div>
  <div id="pin">📍</div>
  <div id="zoom"><button id="in" type="button" aria-label="Zoom in">+</button><button id="out" type="button" aria-label="Zoom out">−</button></div>
  <div id="hint">Drag the map to place the pin.</div>
  <div id="credit">© OpenStreetMap contributors</div>
  <script>
    var lat = ${Number(coords.latitude)}, lng = ${Number(coords.longitude)}, zoom = 16;
    var map = document.getElementById('map'), tiles = document.getElementById('tiles');
    var cache = {};
    function world() { return 256 * Math.pow(2, zoom); }
    function toPx(la, ln) {
      var w = world(), s = Math.sin(Math.max(-85, Math.min(85, la)) * Math.PI / 180);
      return { x: (ln + 180) / 360 * w, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w };
    }
    function fromPx(x, y) {
      var w = world();
      y = Math.max(0, Math.min(w, y));
      lng = (((x / w * 360) % 360) + 360) % 360 - 180;
      lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / w))) * 180 / Math.PI;
    }
    function render() {
      var c = toPx(lat, lng), vw = map.clientWidth, vh = map.clientHeight;
      var left = c.x - vw / 2, top = c.y - vh / 2, n = Math.pow(2, zoom), seen = {};
      for (var tx = Math.floor(left / 256); tx <= Math.floor((left + vw) / 256); tx++) {
        for (var ty = Math.floor(top / 256); ty <= Math.floor((top + vh) / 256); ty++) {
          if (ty < 0 || ty >= n) continue;
          var key = zoom + '/' + tx + '/' + ty, img = cache[key];
          seen[key] = 1;
          if (!img) {
            img = document.createElement('img');
            img.draggable = false;
            img.src = 'https://tile.openstreetmap.org/' + zoom + '/' + (((tx % n) + n) % n) + '/' + ty + '.png';
            tiles.appendChild(img);
            cache[key] = img;
          }
          img.style.left = Math.round(tx * 256 - left) + 'px';
          img.style.top = Math.round(ty * 256 - top) + 'px';
        }
      }
      for (var k in cache) if (!seen[k]) { tiles.removeChild(cache[k]); delete cache[k]; }
    }
    function report() {
      var pin = { type: 'sheconomy-map-pin', latitude: lat, longitude: lng };
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(pin));
      else if (window.parent !== window) window.parent.postMessage(pin, '*');
    }
    var drag = null;
    map.addEventListener('pointerdown', function (e) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { map.setPointerCapture(e.pointerId); } catch (err) {}
      map.style.cursor = 'grabbing';
      document.getElementById('hint').style.display = 'none';
    });
    map.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var c = toPx(lat, lng);
      fromPx(c.x - (e.clientX - drag.x), c.y - (e.clientY - drag.y));
      drag.x = e.clientX; drag.y = e.clientY;
      render();
    });
    function end(e) {
      if (!drag || drag.id !== e.pointerId) return;
      drag = null;
      map.style.cursor = 'grab';
      report();
    }
    map.addEventListener('pointerup', end);
    map.addEventListener('pointercancel', end);
    document.getElementById('in').onclick = function () { if (zoom < 19) { zoom++; render(); } };
    document.getElementById('out').onclick = function () { if (zoom > 3) { zoom--; render(); } };
    window.addEventListener('resize', render);
    render();
  </script>
</body>
</html>`
}

/** Cross-platform map pin sheet → reverse geocode → confirm. */
export function MapAddressPicker({
  open,
  onOpenChange,
  initialCoords,
  onConfirm,
}: MapAddressPickerProps) {
  const ui = useAppUi()
  const sharedLocation = useOptionalUserLocation()
  const [coords, setCoords] = useState<LatLng | null>(
    initialCoords ?? sharedLocation?.coords ?? null,
  )
  const [anchor, setAnchor] = useState<LatLng | null>(null)
  const [preview, setPreview] = useState<ResolvedAddress | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setAnchor(null)
      return
    }
    let cancelled = false
    setError(null)
    setPreview(null)
    const place = (next: LatLng) => {
      if (cancelled) return
      setAnchor(next)
      setCoords(next)
    }

    void (async () => {
      if (initialCoords) return place(initialCoords)
      if (sharedLocation?.coords) return place(sharedLocation.coords)
      setLoading(true)
      try {
        const position = await getCurrentPosition({ accuracy: 'balanced' })
        if (cancelled) return
        setLoading(false)
        if (!position.coords) {
          setError(position.error ?? 'Could not get your location.')
          place({ latitude: 19.076, longitude: 72.8777 })
          return
        }
        place(position.coords)
      } catch {
        if (cancelled) return
        setLoading(false)
        setError('Could not get your location.')
        place({ latitude: 19.076, longitude: 72.8777 })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, initialCoords, sharedLocation?.coords])

  useEffect(() => {
    if (!open || !coords || !anchor) return
    let cancelled = false
    setLoading(true)
    const handle = setTimeout(() => {
      void (async () => {
        const result = await reverseGeocode(coords).catch(() => ({
          data: null,
          error: null,
          unavailable: true,
        }))
        if (cancelled) return
        setLoading(false)
        if (result.data) {
          setPreview({ ...result.data, source: 'map' })
          setError(null)
        } else if (!result.unavailable) {
          setError(result.error)
        } else {
          setPreview({
            address_line_1: '',
            address_line_2: '',
            city: '',
            state: '',
            postal_code: '',
            country: '',
            latitude: coords.latitude,
            longitude: coords.longitude,
            place_id: null,
            formatted: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
            source: 'map',
          })
        }
      })()
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(handle)
    }
  }, [anchor, coords, open])

  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return
    function onMessage(event: MessageEvent) {
      const data = event.data
      if (!data || typeof data !== 'object' || data.type !== 'sheconomy-map-pin') return
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        setCoords({ latitude: data.latitude, longitude: data.longitude })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [open])

  const html = useMemo(() => (anchor ? buildMapHtml(anchor) : ''), [anchor])
  const source = useMemo(() => ({ html, baseUrl: 'https://sheconomy.in' }), [html])

  function handleConfirm() {
    if (!preview) return
    onConfirm(preview)
    onOpenChange(false)
  }

  return (
    <AppBottomSheet open={open} onOpenChange={onOpenChange} title="Drop a pin" disableDrag>
      <YStack gap="$3" width="100%" minHeight={420}>
        <YStack height={280} borderRadius={16} overflow="hidden" backgroundColor={ui.surfaceMuted}>
          {html ? (
            Platform.OS === 'web' ? (
              <iframe
                title="Map pin"
                srcDoc={html}
                style={{ border: 0, width: '100%', height: '100%' }}
              />
            ) : (
              <WebView
                originWhitelist={['*']}
                source={source}
                scrollEnabled={false}
                bounces={false}
                overScrollMode="never"
                nestedScrollEnabled
                onMessage={(event) => {
                  try {
                    const data = JSON.parse(event.nativeEvent.data) as LatLng
                    if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
                      setCoords({ latitude: data.latitude, longitude: data.longitude })
                    }
                  } catch {
                    // ignore
                  }
                }}
                style={{ flex: 1, width: '100%', height: '100%' }}
              />
            )
          ) : (
            <YStack flex={1} alignItems="center" justifyContent="center">
              <Spinner size="large" />
            </YStack>
          )}
        </YStack>

        {error ? (
          <Text fontSize={13} color={ui.danger}>
            {error}
          </Text>
        ) : null}

        <YStack gap="$1">
          <Text fontSize={13} color={ui.textMuted}>
            Selected location
          </Text>
          <Text fontSize={14} color={ui.text} fontWeight="600">
            {loading
              ? 'Resolving address…'
              : preview?.formatted ||
                (coords
                  ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                  : '—')}
          </Text>
        </YStack>

        <XStack gap="$2">
          <Button
            tone="outline"
            flex={1}
            borderRadius={999}
            onPress={() => onOpenChange(false)}
          >
            <Text fontWeight="600">Cancel</Text>
          </Button>
          <Button
            tone="primary"
            flex={1}
            borderRadius={999}
            disabled={!preview || loading}
            onPress={handleConfirm}
          >
            <Text fontWeight="600" color={ui.onBrand}>
              Use this pin
            </Text>
          </Button>
        </XStack>
      </YStack>
    </AppBottomSheet>
  )
}
