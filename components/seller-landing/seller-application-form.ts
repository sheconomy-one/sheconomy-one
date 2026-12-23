import type { Href } from 'one'

export const SELLER_APPLICATION_FORM_ID = 'seller-application-form'
export const SELLER_APPLY_QUERY = 'apply'
export const SELLER_LANDING_APPLY_HREF = '/sellerlanding?apply=1' as Href

type PageScrollController = {
  scrollToEnd: () => void
  scrollToOffset?: (y: number) => void
}

let pageScrollController: PageScrollController | null = null

export function setSellerLandingPageScrollController(controller: PageScrollController | null) {
  pageScrollController = controller
}

function isScrollableOverflow(value: string) {
  // RN web ScrollView often reports overflow:hidden while still accepting scrollTop.
  return value === 'auto' || value === 'scroll' || value === 'overlay' || value === 'hidden'
}

function nearestScrollRoot(node: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = node.parentElement
  while (el) {
    const overflowY = window.getComputedStyle(el).overflowY
    if (isScrollableOverflow(overflowY) && el.scrollHeight > el.clientHeight + 1) {
      return el
    }
    el = el.parentElement
  }

  const doc = document.documentElement
  if (doc.scrollHeight > doc.clientHeight + 1) return doc
  if (document.body.scrollHeight > document.body.clientHeight + 1) return document.body
  return null
}

function findSellerApplicationFormNode(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return (
    document.getElementById(SELLER_APPLICATION_FORM_ID) ??
    document.querySelector<HTMLElement>(`[nativeid="${SELLER_APPLICATION_FORM_ID}"]`) ??
    document.querySelector<HTMLElement>(`[data-seller-application-form="true"]`)
  )
}

export function isSellerApplicationFormVisible() {
  const node = findSellerApplicationFormNode()
  if (!node) return false
  const rect = node.getBoundingClientRect()
  const viewHeight = window.innerHeight || document.documentElement.clientHeight || 0
  return rect.top < viewHeight - 48 && rect.bottom > 80
}

function scrollRootToNode(root: HTMLElement, node: HTMLElement) {
  const rootRect = root.getBoundingClientRect()
  const nodeRect = node.getBoundingClientRect()
  const nextTop = Math.max(0, root.scrollTop + (nodeRect.top - rootRect.top) - 12)
  root.scrollTop = nextTop
  if (typeof root.scrollTo === 'function') {
    root.scrollTo({ top: nextTop, behavior: 'auto' })
  }
}

function scrollWindowToNode(node: HTMLElement) {
  const top = Math.max(0, node.getBoundingClientRect().top + window.scrollY - 12)
  window.scrollTo({ top, behavior: 'auto' })
  document.documentElement.scrollTop = top
}

function scrollEveryAncestor(node: HTMLElement) {
  let el: HTMLElement | null = node.parentElement
  while (el) {
    if (el.scrollHeight > el.clientHeight + 1) {
      scrollRootToNode(el, node)
    }
    el = el.parentElement
  }
}

let scrollLoopTimer: ReturnType<typeof setInterval> | null = null

/** Keep trying until the application form is actually on screen. */
export function startSellerApplicationFormScroll() {
  if (scrollLoopTimer) {
    clearInterval(scrollLoopTimer)
    scrollLoopTimer = null
  }
  // Native has a `window` global but no DOM; the form is the last section, so follow
  // the page end while the deferred form mounts and grows.
  if (typeof document === 'undefined') {
    let nativeAttempts = 0
    pageScrollController?.scrollToEnd()
    scrollLoopTimer = setInterval(() => {
      nativeAttempts += 1
      pageScrollController?.scrollToEnd()
      if (nativeAttempts >= 8 && scrollLoopTimer) {
        clearInterval(scrollLoopTimer)
        scrollLoopTimer = null
      }
    }, 150)
    return
  }
  let attempts = 0
  let stableVisible = 0
  let lastHeight = 0
  const tick = () => {
    attempts += 1
    const node = findSellerApplicationFormNode()
    const height = node?.scrollHeight ?? document.documentElement.scrollHeight
    if (height !== lastHeight) {
      lastHeight = height
      stableVisible = 0
    }
    const visible = scrollToSellerApplicationForm() || isSellerApplicationFormVisible()
    if (visible) stableVisible += 1
    else stableVisible = 0
    // Keep correcting until layout settles; early "visible" can happen before sections expand.
    if ((attempts >= 20 && stableVisible >= 8) || attempts >= 80) {
      if (scrollLoopTimer) clearInterval(scrollLoopTimer)
      scrollLoopTimer = null
    }
  }
  tick()
  scrollLoopTimer = setInterval(tick, 100)
}

/** Scroll the seller application form into view, including One inner page scrollers. */
export function scrollToSellerApplicationForm(): boolean {
  const node = findSellerApplicationFormNode()
  if (node) {
    const root = nearestScrollRoot(node)
    if (root && root !== document.documentElement && root !== document.body) {
      scrollRootToNode(root, node)
    }
    if (!isSellerApplicationFormVisible()) {
      scrollEveryAncestor(node)
    }
    if (!isSellerApplicationFormVisible()) {
      node.scrollIntoView({ block: 'start', behavior: 'auto' })
      scrollWindowToNode(node)
    }
    if (!isSellerApplicationFormVisible() && pageScrollController?.scrollToOffset) {
      const y = Math.max(0, node.getBoundingClientRect().top + (nearestScrollRoot(node)?.scrollTop ?? window.scrollY) - 12)
      pageScrollController.scrollToOffset(y)
    }
    return isSellerApplicationFormVisible()
  }

  pageScrollController?.scrollToEnd()
  return false
}

export type SellerApplicationStep = 1 | 2 | 3 | 4

/**
 * Seller onboarding: sign in, complete human verification if needed,
 * create a shop only when none exists, then listing / dashboard.
 */
export function resolveSellerApplicationStep(input: {
  isAuthenticated: boolean
  hasShop: boolean
  isHumanVerified: boolean
}): SellerApplicationStep {
  if (!input.isAuthenticated) return 1
  if (!input.isHumanVerified) return 2
  if (input.hasShop) return 4
  return 3
}

export function sellerApplyRequested(search?: string | null, hash?: string | null) {
  const query = search?.startsWith('?') ? search.slice(1) : (search ?? '')
  const params = new URLSearchParams(query)
  if (params.get(SELLER_APPLY_QUERY) === '1') return true
  const bareHash = (hash ?? '').replace(/^#/, '')
  return bareHash === SELLER_APPLICATION_FORM_ID
}
