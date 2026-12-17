import { ActivityIndicator, StyleSheet, View } from 'react-native'

/**
 * Visible Suspense placeholder — never `null`.
 * Plain RN only (safe before TamaguiProvider). Used for provider/shell gates
 * so web never paints a blank white viewport while lazy chunks resolve.
 */
export function SoftLoadFallback() {
  return (
    <View style={styles.root} accessibilityLabel="Loading" accessibilityRole="progressbar">
      <ActivityIndicator size="large" color="#D81B60" />
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
})
