import type { ComponentType, ReactNode } from 'react'
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import {
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'

import { Sheet, SheetFrame, SheetHandle, SheetOverlay } from '~/components/ui/Sheet'
import { Icons, ScrollView, Text, XStack, YStack } from '~/components/ui/chrome'
import { KeyboardAvoidedByParentContext, useRevealFocusedInput } from '~/components/ui/ScrollView'
import { radius } from '~/config/tokens'
import { useFullscreenOverlayInsets } from '~/hooks/useFullscreenOverlayInsets'
import { useFullscreenOverlaySize } from '~/hooks/useFullscreenOverlaySize'
import { useKeyboardBottomInset } from '~/hooks/useKeyboardVisible'
import { useOverlayDismiss } from '~/hooks/useOverlayDismiss'
import { useAppUi } from '~/lib/theme/useAppUi'

// Approximate non-scrolling chrome heights so the scroll body can extend as
// close to full screen as possible while still leaving room for these.
const HANDLE_CHROME = 28
const HEADER_CHROME = 52
const FOOTER_CHROME = 72

/** Native sheets use the shortest timing preset — spring/slow anims felt laggy on iPad. */
const SHEET_ANIMATION = Platform.OS === 'web' ? 'quick' : '100ms'

const isWeb = Platform.OS === 'web'

// ---------------------------------------------------------------------------
// Nested sheets
//
// A modal Tamagui sheet teleports its content to the single root portal host.
// On iOS/Android a second sheet opened from inside an already-open sheet lands
// in that same host behind the full-screen frame of the first one, so it never
// becomes visible — the press looks dead even though state flipped. Web has no
// such limit (real DOM portals stack fine).
//
// So on native an `AppBottomSheet` rendered inside another one registers itself
// as a *layer* on the parent sheet, which stacks it inside its own frame. Same
// component, same props, same look — no platform-specific call sites.
// ---------------------------------------------------------------------------

type SheetLayer = { id: string; node: ReactNode }

type SheetLayerStore = {
  subscribe: (listener: () => void) => () => void
  getLayers: () => SheetLayer[]
  mount: (id: string, node: ReactNode) => void
  unmount: (id: string) => void
  lockDrag: (id: string, locked: boolean) => void
  isDragLocked: () => boolean
}

function createSheetLayerStore(): SheetLayerStore {
  let layers: SheetLayer[] = []
  const dragLocks = new Set<string>()
  const listeners = new Set<() => void>()

  function emit() {
    for (const listener of listeners) listener()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getLayers: () => layers,
    // Updates in place so a re-render of the layer's owner never remounts the
    // layer subtree (which would drop text inputs / scroll position).
    mount(id, node) {
      const index = layers.findIndex((layer) => layer.id === id)
      if (index === -1) {
        layers = [...layers, { id, node }]
      } else {
        if (layers[index].node === node) return
        layers = layers.slice()
        layers[index] = { id, node }
      }
      emit()
    },
    unmount(id) {
      if (!layers.some((layer) => layer.id === id)) return
      layers = layers.filter((layer) => layer.id !== id)
      emit()
    },
    lockDrag(id, locked) {
      if (dragLocks.has(id) === locked) return
      if (locked) dragLocks.add(id)
      else dragLocks.delete(id)
      emit()
    },
    isDragLocked: () => dragLocks.size > 0,
  }
}

const SheetLayerContext = createContext<SheetLayerStore | null>(null)
const noopSubscribe = () => () => undefined
const notLocked = () => false

/** Renders the stacked layers inside the host sheet's frame. */
function SheetLayerOutlet({ store }: { store: SheetLayerStore }) {
  const layers = useSyncExternalStore(store.subscribe, store.getLayers, store.getLayers)

  if (layers.length === 0) return null

  return (
    <>
      {layers.map((layer, index) => (
        <YStack
          key={layer.id}
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          zIndex={100 + index}
        >
          {layer.node}
        </YStack>
      ))}
    </>
  )
}

/**
 * Keeps `node` mounted as a layer of the parent sheet while `open` is true.
 * The element is still built by the caller on every render, so caller state
 * flows through; context, though, resolves where the layer renders — inside
 * the parent sheet's frame, same place the parent's own body sits.
 */
function useSheetLayer(store: SheetLayerStore | null, open: boolean, node: ReactNode) {
  const id = useId()
  const nodeRef = useRef(node)
  nodeRef.current = node

  // No dep array on purpose: every render pushes the fresh element across.
  useEffect(() => {
    if (!store) return
    if (open) store.mount(id, nodeRef.current)
    else store.unmount(id)
  })

  useEffect(() => {
    return () => store?.unmount(id)
  }, [store, id])
}

type BottomSheetHeaderProps = {
  title?: string
  onClose: () => void
}

/** Sheet title row with always-visible close control. */
export function BottomSheetHeader({ title, onClose }: BottomSheetHeaderProps) {
  const ui = useAppUi()

  return (
    <XStack
      paddingHorizontal="$4"
      paddingVertical="$2.5"
      alignItems="center"
      justifyContent="space-between"
      gap="$3"
      borderBottomWidth={1}
      borderBottomColor={ui.borderSubtle}
      minHeight={52}
    >
      <Text flex={1} fontSize={18} fontWeight="700" color={ui.text} letterSpacing={-0.2} numberOfLines={2}>
        {title ?? ''}
      </Text>
      <XStack
        width={40}
        height={40}
        alignItems="center"
        justifyContent="center"
        borderRadius={radius.pill}
        cursor="pointer"
        pointerEvents="auto"
        {...(Platform.OS === 'web'
          ? { 'aria-label': 'Close', role: 'button' as const }
          : { accessibilityLabel: 'Close', accessibilityRole: 'button' as const })}
        hitSlop={8}
        hoverStyle={{ backgroundColor: ui.surfaceHover }}
        pressStyle={{ opacity: 0.75, scale: 0.96 }}
        onPress={onClose}
      >
        <Icons.X size={22} color={ui.text} />
      </XStack>
    </XStack>
  )
}

type SheetSurfaceProps = {
  title?: string
  onClose: () => void
  showHandle: boolean
  scrollable: boolean
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  footer?: ReactNode
  children: ReactNode
  overlayInsets: { top: number; bottom: number }
  keyboardHeight?: number
  maxHeight: number
  /** `Sheet.ScrollView` for a real sheet, a plain one for a stacked layer. */
  scrollComponent: ComponentType<any>
  /** Web-only cap so the body never pushes the footer off screen. */
  scrollMaxHeight?: number
  /** Layers can't be dragged, so they get a static grabber bar. */
  staticHandle?: boolean
  /**
   * Hug content height instead of stretching to the viewport.
   * Used for short sheets (share picker, confirm, end meeting).
   */
  fitContent?: boolean
  /** Stretch a non-scrolling body to the sheet height (see `AppBottomSheet`). */
  fillBody?: boolean
  /** Co-Work More-style: grab handle only (no title / close row). */
  hideHeader?: boolean
  /** Override sheet fill (e.g. Sheconomy meeting plum). */
  surfaceColor?: string
  /** Override grabber / handle color. */
  handleColor?: string
}

/** Handle + header + (scrollable) body + sticky footer — shared by both modes. */
function SheetSurface({
  title,
  onClose,
  showHandle,
  scrollable,
  onScroll,
  footer,
  children,
  overlayInsets,
  keyboardHeight = 0,
  maxHeight,
  scrollComponent: ScrollComponent,
  scrollMaxHeight,
  staticHandle,
  fitContent = false,
  fillBody = false,
  hideHeader = false,
  surfaceColor,
  handleColor,
}: SheetSurfaceProps) {
  const ui = useAppUi()
  const isKeyboardOpen = keyboardHeight > 0
  const sheetBg = surfaceColor ?? ui.surface
  const grabber = handleColor ?? ui.border
  const stretchBody = fillBody && !scrollable && !fitContent
  const scrollerRef = useRef<unknown>(null)
  const revealFocused = useRevealFocusedInput(scrollerRef, scrollable && !isWeb)

  const body = (
    <YStack
      paddingHorizontal="$4"
      paddingTop="$3"
      paddingBottom="$3"
      gap="$3"
      width="100%"
      {...(stretchBody ? { flex: 1, minHeight: 0 } : {})}
    >
      {children}
    </YStack>
  )

  return (
    <YStack
      width="100%"
      {...(fitContent
        ? { maxHeight }
        : { height: '100%' as const, maxHeight, flex: 1 })}
      backgroundColor={sheetBg}
      // Full-screen sheets draw edge-to-edge, so clear the status bar / notch.
      paddingTop={fitContent ? 0 : overlayInsets.top}
      borderTopLeftRadius={fitContent ? 16 : 0}
      borderTopRightRadius={fitContent ? 16 : 0}
      borderBottomLeftRadius={0}
      borderBottomRightRadius={0}
      overflow="hidden"
    >
      {showHandle ? (
        <YStack paddingTop="$2.5" paddingBottom="$1" alignItems="center" width="100%">
          {staticHandle ? (
            <YStack width={40} height={5} borderRadius={radius.pill} backgroundColor={grabber} />
          ) : (
            <SheetHandle backgroundColor={grabber} />
          )}
        </YStack>
      ) : null}

      {!hideHeader ? <BottomSheetHeader title={title} onClose={onClose} /> : null}

      {scrollable ? (
        <ScrollComponent
          ref={scrollerRef}
          {...(revealFocused ? { onFocus: revealFocused } : null)}
          width="100%"
          {...(fitContent ? {} : { flex: 1 })}
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
          onScroll={onScroll}
          scrollEventThrottle={16}
          // Without a footer the body itself has to clear the nav bar.
          contentContainerStyle={{
            paddingBottom: footer ? 0 : (isKeyboardOpen ? 16 : overlayInsets.bottom),
            // Full-screen sheets stretch the body; fit sheets hug content.
            ...(fitContent ? {} : { flexGrow: 1 }),
          }}
          {...(scrollMaxHeight != null
            ? { maxHeight: scrollMaxHeight as unknown as number }
            : {})}
        >
          {body}
        </ScrollComponent>
      ) : (
        <YStack
          {...(fitContent ? {} : { flex: 1 })}
          {...(stretchBody ? { minHeight: 0 } : {})}
          width="100%"
          paddingBottom={footer ? 0 : (isKeyboardOpen ? 16 : overlayInsets.bottom)}
        >
          {body}
        </YStack>
      )}

      {footer ? (
        <YStack
          width="100%"
          paddingHorizontal="$4"
          paddingTop="$3"
          // When keyboard is open, drop the nav bar inset so footer sits right above keyboard.
          paddingBottom={isKeyboardOpen ? 10 : 13 + overlayInsets.bottom}
          marginBottom={0}
          borderTopWidth={1}
          borderTopColor={ui.borderSubtle}
          backgroundColor={sheetBg}
        >
          {footer}
        </YStack>
      ) : null}
    </YStack>
  )
}

type AppBottomSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  children: ReactNode
  /** Sticky footer below scrollable body (e.g. filter actions). */
  footer?: ReactNode
  /** Keep the sheet still while its content handles its own drag gestures. */
  disableDrag?: boolean
  /** Show drag handle above the header. */
  showHandle?: boolean
  /** Wrap body in Sheet.ScrollView (disable for short static content). */
  scrollable?: boolean
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void
  /**
   * Size the sheet to its content instead of filling the viewport.
   * Use for short pickers / confirms (share, end meeting, apps).
   */
  fitContent?: boolean
  /**
   * With `scrollable={false}`, give the body the full sheet height so children
   * can run their own scroll area with a sticky footer (`flex: 1` children).
   */
  fillBody?: boolean
  /** Grab handle only — skip title / close row (More menu style). */
  hideHeader?: boolean
  /** Override sheet fill (Sheconomy meeting plum, etc.). */
  surfaceColor?: string
  /** Override grabber color. */
  handleColor?: string
  /**
   * @deprecated Sheets always cover the full viewport width. Kept for call-site compatibility.
   */
  maxWidth?: number
}

const ListSheetHostContext = createContext<SheetLayerStore | null>(null)

function ListSheetOutlet({ store }: { store: SheetLayerStore }) {
  const layers = useSyncExternalStore(store.subscribe, store.getLayers, store.getLayers)
  return (
    <>
      {layers.map((layer) => (
        <Fragment key={layer.id}>{layer.node}</Fragment>
      ))}
    </>
  )
}

/**
 * Sheets declared inside recycled FlashList cells lose presses on iOS/Android.
 * Wrap a virtualized list with this so every `AppBottomSheet` inside it mounts
 * above the list instead.
 */
export function ListSheetHost({ children }: { children: ReactNode }) {
  const store = useMemo(() => (isWeb ? null : createSheetLayerStore()), [])
  if (!store) return <>{children}</>
  return (
    <>
      <ListSheetHostContext.Provider value={store}>{children}</ListSheetHostContext.Provider>
      <ListSheetOutlet store={store} />
    </>
  )
}

function HostedListSheet({ store, sheet }: { store: SheetLayerStore; sheet: AppBottomSheetProps }) {
  useSheetLayer(store, Boolean(sheet.open), sheet.open ? <AppBottomSheetCore {...sheet} /> : null)
  return null
}

/**
 * Bottom sheet across web, iOS, and Android.
 *
 * Default is full-viewport. Pass `fitContent` for short sheets that should hug
 * their content height (share picker, confirm, end meeting).
 *
 * When an `AppBottomSheet` is opened *inside* another one, native automatically
 * detects the parent sheet context via `SheetLayerContext` and renders as a
 * layer over the parent frame instead of a second (invisible) modal.
 */
export function AppBottomSheet(props: AppBottomSheetProps) {
  const listHost = useContext(ListSheetHostContext)
  const parentLayers = useContext(SheetLayerContext)
  if (listHost && !parentLayers) return <HostedListSheet store={listHost} sheet={props} />
  // Closed native sheets still teleport a portal into the root host. Keep only
  // open ones mounted so sibling sheets don't pile up gesture surfaces.
  if (!isWeb && !props.open && !parentLayers) return null
  return <AppBottomSheetCore {...props} />
}

function AppBottomSheetCore({
  open,
  onOpenChange,
  title,
  children,
  footer,
  disableDrag = false,
  showHandle = true,
  scrollable = true,
  onScroll,
  fitContent = false,
  fillBody = false,
  hideHeader = false,
  surfaceColor,
  handleColor,
}: AppBottomSheetProps) {
  const ui = useAppUi()
  const overlayInsets = useFullscreenOverlayInsets()
  const screen = useFullscreenOverlaySize()
  const keyboardHeight = useKeyboardBottomInset()
  const nativeKeyboardOffset = keyboardHeight
  const sheetBg = surfaceColor ?? ui.surface

  const parentLayers = useContext(SheetLayerContext)
  const asLayer = !isWeb && parentLayers != null

  const layerStore = useMemo(() => (isWeb ? null : createSheetLayerStore()), [])
  const dragLockId = useId()
  useEffect(() => {
    if (!asLayer || !parentLayers || !open || !disableDrag) return
    parentLayers.lockDrag(dragLockId, true)
    return () => parentLayers.lockDrag(dragLockId, false)
  }, [asLayer, disableDrag, dragLockId, open, parentLayers])
  const layerDragLocked = useSyncExternalStore(
    layerStore?.subscribe ?? noopSubscribe,
    layerStore?.isDragLocked ?? notLocked,
    notLocked,
  )

  // Web fit sheets only measure their frame if it already has content while
  // closed; mounting it on open leaves it parked at Tamagui's 10000px offset.
  const keepSurfaceMounted = isWeb && fitContent

  // Space taken by the handle/header/footer that sits outside the scroll body.
  const chromeHeight =
    (showHandle ? HANDLE_CHROME : 0) +
    (hideHeader ? 0 : HEADER_CHROME) +
    (footer ? FOOTER_CHROME : 0) +
    overlayInsets.top +
    overlayInsets.bottom

  function close() {
    onOpenChange(false)
  }

  useOverlayDismiss(open, close)

  const surfaceMaxHeight = Math.max(200, screen.height - nativeKeyboardOffset)

  const surface = open || keepSurfaceMounted ? (
    <SheetSurface
      title={title}
      onClose={close}
      showHandle={showHandle}
      scrollable={scrollable}
      onScroll={onScroll}
      footer={footer}
      overlayInsets={overlayInsets}
      keyboardHeight={keyboardHeight}
      maxHeight={surfaceMaxHeight}
      staticHandle={asLayer}
      fitContent={fitContent}
      fillBody={fillBody}
      hideHeader={hideHeader}
      surfaceColor={surfaceColor}
      handleColor={handleColor}
      scrollComponent={asLayer ? ScrollView : Sheet.ScrollView}
      scrollMaxHeight={
        isWeb
          ? (`calc(100vh - ${chromeHeight + nativeKeyboardOffset}px)` as unknown as number)
          : fitContent
            ? surfaceMaxHeight - chromeHeight
            : undefined
      }
    >
      <KeyboardAvoidedByParentContext.Provider value>{children}</KeyboardAvoidedByParentContext.Provider>
    </SheetSurface>
  ) : null

  // --- nested: stack inside the parent sheet's frame -----------------------
  const layerNode =
    asLayer && open ? (
      <SheetLayerPanel fitContent={fitContent} onDismiss={close}>
        {surface}
      </SheetLayerPanel>
    ) : null
  useSheetLayer(asLayer ? parentLayers : null, open, layerNode)

  if (asLayer) return null

  // --- top level: a real modal sheet ---------------------------------------
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      modal
      dismissOnSnapToBottom
      disableDrag={disableDrag || layerDragLocked}
      snapPoints={fitContent ? ['fit', 0] : [100]}
      snapPointsMode={fitContent ? 'fit' : 'percent'}
      zIndex={100_000}
      animation={SHEET_ANIMATION}
      // Keyboard avoidance is handled here. Tamagui's translation left a gap
      // under the status bar and froze fit-sheet content behind the keyboard.
      moveOnKeyboardChange={false}
    >
      <SheetOverlay animation={SHEET_ANIMATION} />
      <SheetFrame
        padding={0}
        margin={0}
        backgroundColor={sheetBg}
        borderTopLeftRadius={fitContent ? 16 : 0}
        borderTopRightRadius={fitContent ? 16 : 0}
        borderBottomLeftRadius={0}
        borderBottomRightRadius={0}
        overflow="hidden"
        {...(fitContent
          ? {
              width: '100%' as const,
              maxWidth: screen.width,
              // Grow the measured frame by the keyboard so the content rides above it.
              maxHeight: surfaceMaxHeight + nativeKeyboardOffset,
              paddingBottom: nativeKeyboardOffset,
            }
          : {
              height: surfaceMaxHeight,
              maxHeight: surfaceMaxHeight,
              minHeight: surfaceMaxHeight,
              width: screen.width,
              maxWidth: screen.width,
              minWidth: screen.width,
              flex: 1,
              position: 'absolute' as const,
              top: 0,
              left: 0,
              right: 0,
              bottom: nativeKeyboardOffset,
            })}
      >
        {layerStore ? (
          <SheetLayerContext.Provider value={layerStore}>
            {surface}
            <SheetLayerOutlet store={layerStore} />
          </SheetLayerContext.Provider>
        ) : keepSurfaceMounted ? (
          // Closed fit sheets stay mounted off-screen; keep them out of the tab order.
          <div style={{ display: 'contents' }} inert={!open} aria-hidden={!open || undefined}>
            {surface}
          </div>
        ) : (
          surface
        )}
      </SheetFrame>
    </Sheet>
  )
}

/** Opaque full-frame panel used for a sheet stacked on top of another sheet. */
function SheetLayerPanel({
  children,
  fitContent,
  onDismiss,
}: {
  children: ReactNode
  fitContent: boolean
  onDismiss: () => void
}) {
  const ui = useAppUi()

  if (fitContent) {
    return (
      <YStack
        flex={1}
        width="100%"
        height="100%"
        justifyContent="flex-end"
        backgroundColor="rgba(0,0,0,0.45)"
        animation={SHEET_ANIMATION}
        enterStyle={{ opacity: 0 }}
        opacity={1}
      >
        <YStack
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          onPress={onDismiss}
          accessibilityLabel="Close"
          accessibilityRole="button"
        />
        {children}
      </YStack>
    )
  }

  return (
    <YStack
      flex={1}
      width="100%"
      height="100%"
      backgroundColor={ui.surface}
      animation={SHEET_ANIMATION}
      enterStyle={{ opacity: 0, y: 24 }}
      opacity={1}
      y={0}
    >
      {children}
    </YStack>
  )
}
