import type { ComponentProps, ReactNode } from 'react'
import { Platform } from 'react-native'
import { Dialog as TDialog, styled, useDialogContext, XStack } from 'tamagui'

import * as Icons from '~/components/ui/icons'
import { getShadowStyle, radius } from '~/config/tokens'
import { isNativeFullscreenOverlay } from '~/lib/platform/native-fullscreen'
import { useFullscreenOverlayInsets } from '~/hooks/useFullscreenOverlayInsets'
import { KeyboardAvoidedByParentContext } from '~/components/ui/ScrollView'
import { getWebLayoutHeight, useKeyboardBottomInset } from '~/hooks/useKeyboardVisible'
import { useOverlayDismiss } from '~/hooks/useOverlayDismiss'

/** Android Back or Escape closes the dialog this is rendered inside. */
export function DialogBackHandler({ scope }: { scope?: string }) {
  const dialog = useDialogContext(scope)
  useOverlayDismiss(!!dialog?.open, () => dialog.onOpenChange(false))
  return null
}

/**
 * Restyled Tamagui Dialog — same compound API (`Dialog.Trigger`,
 * `Dialog.Content`, …), just with a softer overlay + a premium elevated
 * content card and default enter/exit animations wired up.
 * On iOS/Android the content covers the full device screen.
 */
export const Dialog = TDialog

export const DialogOverlay = styled(
  TDialog.Overlay,
  {
    name: 'DialogOverlay',
    backgroundColor: 'rgba(10, 10, 15, 0.5)',
    animation: 'quick',
    enterStyle: { opacity: 0 },
    exitStyle: { opacity: 0 },
  } as any
)

const StyledDialogContent = styled(
  TDialog.Content,
  {
    name: 'DialogContent',
    backgroundColor: '$background',
    borderRadius: '$8',
    borderWidth: 1,
    borderColor: '$borderColor',
    padding: '$5',
    gap: '$3',
    // Bottom-sheet posture on all platforms (centered modals → sheet).
    maxWidth: '100%',
    width: '100%',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    animation: 'quick',
    enterStyle: { opacity: 0, y: 28 },
    exitStyle: { opacity: 0, y: 28 },
    ...getShadowStyle('lg'),
  } as any
)

export function DialogCloseButton({ label = 'Close dialog' }: { label?: string }) {
  const overlayInsets = useFullscreenOverlayInsets()
  return (
    <Dialog.Close asChild>
      <XStack
        position="absolute"
        top={overlayInsets.top > 0 ? overlayInsets.top + 8 : '$3'}
        right="$3"
        zIndex={20}
        width={36}
        height={36}
        alignItems="center"
        justifyContent="center"
        borderRadius={radius.pill}
        cursor="pointer"
        hoverStyle={{ backgroundColor: '$color3' }}
        pressStyle={{ opacity: 0.75, scale: 0.94 }}
        animation="quick"
        aria-label={label}
      >
        <Icons.X size={20} color="$color11" />
      </XStack>
    </Dialog.Close>
  )
}

export function DialogContent({
  children,
  showClose = true,
  closeLabel,
  ...props
}: ComponentProps<typeof StyledDialogContent> & {
  showClose?: boolean
  closeLabel?: string
  children?: ReactNode
}) {
  const overlayInsets = useFullscreenOverlayInsets()
  const keyboardHeight = useKeyboardBottomInset()
  const paddingRight =
    props.padding === 0 || props.padding === '$0'
      ? props.paddingRight
      : showClose
        ? props.paddingRight ?? '$8'
        : props.paddingRight

  const nativeFullscreenProps =
    isNativeFullscreenOverlay
      ? {
          width: '100%' as const,
          height: '100%' as const,
          maxWidth: '100%' as const,
          maxHeight: '100%' as const,
          borderRadius: 0,
          borderWidth: 0,
          paddingTop: Math.max(overlayInsets.top, 16),
          // Bottom-anchored on an edge-to-edge screen — clear the nav bar.
          paddingBottom: keyboardHeight > 0 ? keyboardHeight : overlayInsets.bottom,
          marginBottom: 0,
          ...(Platform.OS !== 'web' ? { flex: 1 } : null),
        }
      : {
          paddingBottom: 0,
          marginBottom: 0,
          ...(keyboardHeight > 0
            ? {
                bottom: keyboardHeight,
                maxHeight: Math.max(200, getWebLayoutHeight() - keyboardHeight - 16),
              }
            : null),
        }

  return (
    <StyledDialogContent position="relative" {...props} {...nativeFullscreenProps} paddingRight={paddingRight}>
      <DialogBackHandler scope={(props as { scope?: string }).scope} />
      {showClose ? <DialogCloseButton label={closeLabel} /> : null}
      <KeyboardAvoidedByParentContext.Provider value>{children}</KeyboardAvoidedByParentContext.Provider>
    </StyledDialogContent>
  )
}

export const DialogTitle = styled(TDialog.Title, {
  name: 'DialogTitle',
  fontSize: '$6',
  fontWeight: '700',
})

export const DialogDescription = styled(TDialog.Description, {
  name: 'DialogDescription',
  color: '$color11',
  fontSize: '$4',
  lineHeight: '$5',
})
