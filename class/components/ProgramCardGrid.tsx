import { Platform } from 'react-native'
import type { Href } from 'one'

import { ProgramCard } from '~/class/components/ProgramCard'
import type { Program } from '~/class/lib/programs'
import { IdleMount } from '~/components/IdleMount'
import { ViewportMount } from '~/components/ViewportMount'
import { XStack, YStack } from '~/components/ui/chrome'
import { useStableMedia } from '~/hooks/useStableMedia'
import { shouldSkipBackgroundPrefetch } from '~/lib/connectivity/network-quality'

type ProgramCardGridProps = {
  programs: Program[]
  /** Optional per-program href override (e.g. playlist context). */
  hrefForProgram?: (program: Program) => Href
  /** How many leading cards fetch as the LCP candidate. Extra rows stay lazy. */
  priorityCount?: number
  /** Web first paint: render this many cards, then idle-mount the rest. */
  firstPaintCount?: number
}

type ColumnLayout = {
  columns: 1 | 2 | 3 | 4
  basis: `${number}%` | '100%'
  maxWidth: `${number}%` | '100%'
  minWidth: number
}

/** Phone → 1, tablet → 2, desktop → 3, wide → 4. */
export function useProgramCardColumns(): ColumnLayout {
  const media = useStableMedia()

  if (media.gtLg) {
    return { columns: 4, basis: '22%', maxWidth: '24.5%', minWidth: 200 }
  }
  if (media.gtMd) {
    return { columns: 3, basis: '29%', maxWidth: '32%', minWidth: 0 }
  }
  if (media.gtSm) {
    return { columns: 2, basis: '44%', maxWidth: '48.5%', minWidth: 0 }
  }
  return { columns: 1, basis: '100%', maxWidth: '100%', minWidth: 0 }
}

/** Responsive program card grid — 1 / 2 / 3 / 4 columns by screen size. */
export function ProgramCardGrid({
  programs,
  hrefForProgram,
  priorityCount = 0,
  firstPaintCount,
}: ProgramCardGridProps) {
  const { columns, basis, maxWidth, minWidth } = useProgramCardColumns()

  if (!programs.length) return null

  const cap =
    Platform.OS === 'web' && firstPaintCount && firstPaintCount > 0
      ? Math.min(firstPaintCount, programs.length)
      : programs.length
  const first = programs.slice(0, cap)
  const rest = programs.slice(cap)

  const cards = (list: Program[], offset: number) =>
    list.map((program, index) => (
      <XStack
        key={program.id}
        flexBasis={basis}
        flexGrow={columns === 1 ? 0 : 1}
        flexShrink={1}
        minWidth={minWidth}
        maxWidth={maxWidth}
        width={columns === 1 ? '100%' : undefined}
      >
        <ProgramCard
          program={program}
          width="100%"
          href={hrefForProgram?.(program)}
          priority={offset + index < priorityCount}
        />
      </XStack>
    ))

  return (
    <YStack gap="$4" width="100%">
      <XStack gap="$4" flexWrap="wrap" width="100%" alignItems="stretch">
        {cards(first, 0)}
      </XStack>
      {rest.length ? (
        shouldSkipBackgroundPrefetch() ? (
          <ViewportMount rootMargin="480px" minHeight={220} fallback={<YStack width="100%" minHeight={220} />}>
            <XStack gap="$4" flexWrap="wrap" width="100%" alignItems="stretch">
              {cards(rest, cap)}
            </XStack>
          </ViewportMount>
        ) : (
          <IdleMount timeoutMs={600} fallback={<YStack width="100%" minHeight={220} />}>
            <XStack gap="$4" flexWrap="wrap" width="100%" alignItems="stretch">
              {cards(rest, cap)}
            </XStack>
          </IdleMount>
        )
      ) : null}
    </YStack>
  )
}
