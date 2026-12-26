import { StyleSheet, View } from 'react-native'

/**
 * Suspense / soft-nav placeholder — never a spinner.
 * Paints skeleton blocks on the storefront background so routes never
 * show a blank-white or stuck loader while chunks resolve.
 */
export function SoftLoadFallback() {
  return (
    <View
      style={styles.root}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.hero} />
      <View style={styles.row} />
      <View style={styles.rowShort} />
      <View style={styles.card} />
      <View style={styles.card} />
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
