import { useEffect, useState, type ReactNode } from 'react'
import { View } from 'react-native'

import {
  recordSponsoredImpressionOnce,
  type SponsoredFeedItem,
} from '~/community/lib/sponsored-ads'
import { useInView } from '~/hooks/useInView'

export function SponsoredPostImpressionBoundary({
  item,
  children,
}: {
  item: SponsoredFeedItem
  children: ReactNode
}) {
  const [recorded, setRecorded] = useState<SponsoredFeedItem | null>(null)
  const { ref, inView } = useInView({ threshold: 0.5, enabled: recorded !== item })

  useEffect(() => {
    if (!inView || recorded === item) return
    recordSponsoredImpressionOnce(item)
    setRecorded(item)
  }, [inView, item, recorded])

  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  )
}
