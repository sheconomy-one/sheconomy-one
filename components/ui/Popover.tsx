import type { ComponentProps, ReactNode } from 'react'
import { Popover as TPopover, styled } from 'tamagui'

import { NativeFullscreenAdapt } from '~/components/ui/NativeFullscreenAdapt'
import { getShadowStyle } from '~/config/tokens'
import { isNativeFullscreenOverlay } from '~/lib/platform/native-fullscreen'

export const Popover = TPopover

const StyledPopoverContent = styled(
  TPopover.Content,
  {
    name: 'PopoverContent',
    backgroundColor: '$background',
    borderRadius: '$6',
    borderWidth: 1,
    borderColor: '$borderColor',
    padding: '$3.5',
    gap: '$2',
    animation: 'quick',
    enterStyle: { opacity: 0, scale: 0.96, y: -4 },
    exitStyle: { opacity: 0, scale: 0.96, y: -4 },
    ...getShadowStyle('md'),
  } as any
)

export const PopoverArrow = styled(TPopover.Arrow, {
  name: 'PopoverArrow',
  borderWidth: 1,
  borderColor: '$borderColor',
})

/**
 * Popover content. Always adapts into a bottom sheet on web, iOS, and Android.
 */
export function PopoverContent({
  children,
  ...props
}: ComponentProps<typeof StyledPopoverContent> & { children?: ReactNode }) {
  const sheetProps = {
    width: '100%' as const,
    maxWidth: '100%' as const,
    borderRadius: isNativeFullscreenOverlay ? 0 : undefined,
    borderWidth: isNativeFullscreenOverlay ? 0 : undefined,
    // The adapted sheet already clears the status bar; leave room for its close button.
    paddingTop: 56,
    paddingBottom: 0,
    marginBottom: 0,
    ...(isNativeFullscreenOverlay ? { flex: 1 } : null),
  }

  return (
    <>
      <NativeFullscreenAdapt />
      <StyledPopoverContent {...props} {...sheetProps}>
        {children}
      </StyledPopoverContent>
    </>
  )
}
