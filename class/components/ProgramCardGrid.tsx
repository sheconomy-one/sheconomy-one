import { Platform } from 'react-native'
import type { Href } from 'one'

import { ProgramCard } from '~/class/components/ProgramCard'
import type { Program } from '~/class/lib/programs'
import { XStack, YStack } from '~/components/ui/chrome'
import { useStableMedia } from '~/hooks/useStableMedia'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { useDeferredReveal } from '~/hooks/useDeferredReveal'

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
  const { width } = useStableWindowDimensions()
  // Native keeps mobile chrome, but iPad / Android tablets still fit more cards.
  const native = Platform.OS !== 'web'

  if (media.gtLg || (native && width >= 1200)) {
    return { columns: 4, basis: '22%', maxWidth: '24.5%', minWidth: 200 }
  }
  if (media.gtMd || (native && width >= 900)) {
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
  const { revealed, placeholderRef } = useDeferredReveal(!!firstPaintCount)

  if (!programs.length) return null

  const cap =
    Platform.OS === 'web' && firstPaintCount && firstPaintCount > 0
      ? Math.min(firstPaintCount, programs.length)
      : programs.length
  const first = programs.slice(0, cap)
  const rest = programs.slice(cap)

  const visible = revealed ? [...first, ...rest] : first
  const rows: Program[][] = []
  for (let i = 0; i < visible.length; i += columns) {
    rows.push(visible.slice(i, i + columns))
  }

  return (
    <YStack gap="$4" width="100%">
      {rows.map((row, rowIndex) => (
        <XStack key={row[0]?.id ?? `program-row-${rowIndex}`} gap="$4" width="100%" alignItems="stretch">
          {row.map((program, index) => (
            <XStack
              key={program.id}
              flex={columns === 1 ? undefined : 1}
              flexBasis={basis}
              minWidth={minWidth}
              maxWidth={maxWidth}
              width={columns === 1 ? '100%' : undefined}
            >
              <ProgramCard
                program={program}
                width="100%"
                href={hrefForProgram?.(program)}
                priority={rowIndex * columns + index < priorityCount}
              />
            </XStack>
          ))}
        </XStack>
      ))}
      {rest.length && !revealed ? (
        <div ref={placeholderRef} style={{ width: '100%', minHeight: 220 }} />
      ) : null}
    </YStack>
  )
}
