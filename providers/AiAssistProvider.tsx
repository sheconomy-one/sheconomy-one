import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { usePathname } from 'one'

import { YStack } from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { resolveAiRouteContext } from '~/lib/ai/context'
import { ListingAssistHandlersProvider } from '~/providers/listing-assist-handlers'
import {
  AiAssistContext,
  type AiAssistContextValue,
  type OpenAssistOptions,
} from '~/providers/ai-assist-context'

const AiAssistSheet = lazy(() =>
  import('~/components/ai/AiAssistSheet').then((module) => ({ default: module.AiAssistSheet })),
)

/** App-wide SHERPA assistant host. Hooks live in `ai-assist-context` for Fast Refresh. */
export function AiAssistProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/'
  const { isDesktopWeb } = useAppLayout()
  const documentScroll = Platform.OS === 'web' && isDesktopWeb
  const routeContext = useMemo(() => resolveAiRouteContext(pathname), [pathname])

  const [open, setOpen] = useState(false)
  const [override, setOverride] = useState<OpenAssistOptions | null>(null)
  const [draftPrompt, setDraftPrompt] = useState<string | null>(null)
  const [autoSendPrompt, setAutoSendPrompt] = useState(false)

  const openAssist = useCallback((options?: OpenAssistOptions) => {
    setOverride(options ?? null)
    setDraftPrompt(options?.prompt?.trim() || null)
    setAutoSendPrompt(Boolean(options?.autoSend && options?.prompt?.trim()))
    setOpen(true)
  }, [])

  const closeAssist = useCallback(() => {
    setOpen(false)
    setAutoSendPrompt(false)
  }, [])

  const clearDraft = useCallback(() => {
    setDraftPrompt(null)
    setAutoSendPrompt(false)
  }, [])

  const value = useMemo<AiAssistContextValue>(
    () => ({
      open,
      routeContext,
      openAssist,
      closeAssist,
      draftPrompt,
      autoSendPrompt,
      override,
      clearDraft,
    }),
    [
      open,
      routeContext,
      openAssist,
      closeAssist,
      draftPrompt,
      autoSendPrompt,
      override,
      clearDraft,
    ],
  )

  return (
    <AiAssistContext.Provider value={value}>
      <ListingAssistHandlersProvider>
        <YStack
          flex={documentScroll ? undefined : 1}
          flexGrow={documentScroll ? 1 : undefined}
          flexShrink={documentScroll ? 0 : undefined}
          width="100%"
          position="relative"
          pointerEvents="box-none"
          style={documentScroll ? ({ flex: '1 0 auto', minHeight: '100dvh' } as const) : undefined}
        >
          {children}
          {open ? (
            <Suspense fallback={null}>
              <AiAssistSheet />
            </Suspense>
          ) : null}
        </YStack>
      </ListingAssistHandlersProvider>
    </AiAssistContext.Provider>
  )
}
