import { StyleSheet, View } from 'react-native'

function isDarkFallback(): boolean {
  if (typeof document === 'undefined') return false
  const root = document.documentElement
  if (root.classList.contains('t_dark') || root.getAttribute('data-theme') === 'dark') return true
  if (document.body?.classList.contains('t_dark')) return true
  if (document.querySelector('.t_dark')) return true
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
}

/**
 * Suspense / soft-nav placeholder — never a spinner.
 * Paints skeleton blocks on the storefront background so routes never
 * show a blank-white or stuck loader while chunks resolve.
 */
export function SoftLoadFallback() {
  const dark = isDarkFallback()
  const palette = dark ? darkStyles : styles
  return (
    <View
      style={palette.root}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={palette.hero} />
      <View style={palette.row} />
      <View style={palette.rowShort} />
      <View style={palette.card} />
      <View style={palette.card} />
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    minHeight: 240,
    backgroundColor: '#fef5f9',
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  hero: {
    height: 148,
    borderRadius: 16,
    backgroundColor: '#f3dce6',
  },
  row: {
    height: 16,
    width: '72%',
    borderRadius: 8,
    backgroundColor: '#f3dce6',
  },
  rowShort: {
    height: 12,
    width: '44%',
    borderRadius: 8,
    backgroundColor: '#f6e6ee',
  },
  card: {
    height: 88,
    borderRadius: 14,
    backgroundColor: '#f6e6ee',
  },
})

const darkStyles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    minHeight: 240,
    backgroundColor: '#241118',
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  hero: {
    height: 148,
    borderRadius: 16,
    backgroundColor: '#3d1927',
  },
  row: {
    height: 16,
    width: '72%',
    borderRadius: 8,
    backgroundColor: '#3d1927',
  },
  rowShort: {
    height: 12,
    width: '44%',
    borderRadius: 8,
    backgroundColor: '#491c2e',
  },
  card: {
    height: 88,
    borderRadius: 14,
    backgroundColor: '#3d1927',
  },
})
