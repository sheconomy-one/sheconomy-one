import type { ReactNode } from 'react'
import { Platform, View } from 'react-native'

import {
  Button,
  Spinner,
  Text,
  YStack,
} from '~/components/ui/chrome'
import { useInfiniteScroll } from '~/hooks/useInfiniteScroll'
import { useAppUi } from '~/lib/theme/useAppUi'

type LoadMoreSentinelProps = {
  hasMore: boolean
  isLoadingMore: boolean
  onLoadMore: () => void
  label?: string
  /** Distance before the sentinel enters view that triggers load (px). */
  rootMargin?: string | number
  /** Pause auto-loading after a failed page and offer a retry instead. */
  failed?: boolean
}

export function LoadMoreSentinel({
  hasMore,
  isLoadingMore,
  onLoadMore,
  label = 'Load more',
  rootMargin = '600px',
  failed = false,
}: LoadMoreSentinelProps) {
  const ui = useAppUi()
  const { sentinelRef, supportsAutoLoad } = useInfiniteScroll(onLoadMore, {
    enabled: hasMore && !isLoadingMore && !failed,
    rootMargin,
  })

  if (!hasMore && !isLoadingMore) return null

  const body = (
    <YStack
      width="100%"
      alignItems="center"
      justifyContent="center"
      paddingVertical="$3"
      gap="$2"
      minHeight={1}
    >
      {isLoadingMore ? (
        <>
          <Spinner size="small" />
          <Text fontSize={12} color={ui.textMuted}>
            Loading more…
          </Text>
        </>
      ) : hasMore && failed ? (
        <>
          <Text fontSize={13} color={ui.textSecondary}>
            Could not load more.
          </Text>
          <Button tone="outline" size="$3" borderRadius={999} onPress={() => onLoadMore()}>
            Try again
          </Button>
        </>
      ) : hasMore && !supportsAutoLoad ? (
        <Button tone="outline" size="$3" borderRadius={999} onPress={onLoadMore}>
          {label}
        </Button>
      ) : hasMore ? (
        <Text fontSize={12} color={ui.textMuted}>
          Loading more…
        </Text>
      ) : null}
    </YStack>
  )

  if (Platform.OS === 'web') {
    return (
      <div
        ref={sentinelRef as never}
        data-load-more-sentinel="true"
        style={{ width: '100%', minHeight: 1 }}
      >
        {body}
      </div>
    )
  }

  return (
    // RN View guarantees measureInWindow — Tamagui YStack refs often do not.
    <View
      ref={sentinelRef as never}
      collapsable={false}
      style={{ width: '100%', minHeight: 1 }}
      onLayout={() => {
        // Native: re-measure after layout so visibility checks see the sentinel.
      }}
    >
      {body}
    </View>
  )
}

type LoadMoreEndProps = {
  children?: ReactNode
}

export function LoadMoreEnd({ children }: LoadMoreEndProps) {
  const ui = useAppUi()

  return (
    <YStack width="100%" alignItems="center" paddingVertical="$3">
      {children ?? (
        <Text fontSize={12} color={ui.textMuted}>
          You&apos;ve reached the end
        </Text>
      )}
    </YStack>
  )
}
