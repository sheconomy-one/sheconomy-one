import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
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

let loadedSheet: ComponentType | null = null
let sheetRequest: Promise<ComponentType> | null = null

function loadAiAssistSheet() {
  sheetRequest ??= import('~/components/ai/AiAssistSheet').then(
    (module) => {
      loadedSheet = module.AiAssistSheet
      return module.AiAssistSheet
    },
    (error: unknown) => {
      sheetRequest = null
      throw error
    },
  )
  return sheetRequest
}

/**
 * Loaded through state instead of React.lazy: on Android a suspended lazy
 * sheet could stay on its fallback while the home feed kept re-rendering.
 */
function AiAssistSheetHost({ onFail }: { onFail: () => void }) {
  const [Sheet, setSheet] = useState<ComponentType | null>(() => loadedSheet)

  useEffect(() => {
    if (Sheet) return
    let cancelled = false
    loadAiAssistSheet().then(
      (component) => {
        if (!cancelled) setSheet(() => component)
      },
      () => {
        if (!cancelled) onFail()
      },
    )
    return () => {
      cancelled = true
    }
  }, [Sheet, onFail])

  return Sheet ? <Sheet /> : null
}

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

  useEffect(() => {
    if (Platform.OS === 'web') return
    // Warm the sheet module so the first tap on SHERPA opens without a stall.
    const timer = setTimeout(() => {
      void loadAiAssistSheet().catch(() => {})
    }, 4000)
    return () => clearTimeout(timer)
  }, [])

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
          {open ? <AiAssistSheetHost onFail={closeAssist} /> : null}
        </YStack>
      </ListingAssistHandlersProvider>
    </AiAssistContext.Provider>
  )
}
