import { withAiLanguage } from '~/lib/ai/language'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { supabase } from '~/lib/supabase'

export type OwnedRankKind =
  | 'for_you'
  | 'similar'
  | 'frequently_bought_together'
  | 'posts'
  | 'jobs'
  | 'people'
  | 'programs'
  | 'low_stock'
  | 'unfulfilled'

const SHERPA_URL = 'https://d314vqsvc8rb4h.cloudfront.net'

const GUEST_ACTIONS = new Set(['ai_search', 'chat', 'suggestions', 'writing_check', 'translate', 'describe_search_image'])
const GUEST_RANK = new Set(['similar', 'frequently_bought_together'])

export function readableAiError(message: string): string {
  if (/unauthorized/i.test(message)) return 'Sign in to ask about your own orders or shop.'
  return toUserFacingError(message, 'SHERPA is unavailable right now. Please try again.')
}

const OWNED_ACTIONS = new Set([
  'chat',
  'suggestions',
  'ai_search',
  'comment_suggestions',
  'comment_draft',
  'chat_suggestions',
  'meeting_draft',
  'post_draft',
  'post_suggestions',
  'shop_draft',
  'listing_draft_from_image',
  'listing_suggestions',
  'moderate_text',
  'moderate_image',
  'feedback',
  'writing_check',
  'translate',
  'describe_search_image',
])

/** True when SHERPA can generate a try-on image. Unpaid image plans stay hidden. */
export async function ownedTryOnReady(): Promise<boolean> {
  const base = ownedAiServiceUrl()
  if (!base) return true
  try {
    const response = await fetch(`${base}/health`, { signal: timeoutSignal(4000) })
    if (!response.ok) return false
    const payload = (await response.json()) as { tryOn?: boolean }
    return payload.tryOn === true
  } catch {
    return false
  }
}

export function ownedAiServiceUrl(): string {
  const raw = process.env.EXPO_PUBLIC_AI_SERVICE_URL
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/\/$/, '') : ''
  return trimmed || SHERPA_URL
}

export function usesOwnedAiAction(action: string): boolean {
  return OWNED_ACTIONS.has(action) && ownedAiServiceUrl() != null
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  const timeout = (AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout
  if (typeof timeout === 'function') return timeout(ms)
  return undefined
}

async function authHeader(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return token ? `Bearer ${token}` : null
}

const HOST_BACKOFF_MS = 60_000
/** Text transforms that need no account data can run without a session. */
const ANONYMOUS_OK_ACTIONS = new Set(['writing_check', 'translate'])
const ANONYMOUS_HEDGE_MS = 2_500
const RANK_TIMEOUT_MS = 4_000

type HostHealth = { auth: string | null; pausedUntil: number; healthy: boolean }
const hostHealth: Record<'session' | 'guest', HostHealth> = {
  session: { auth: null, pausedUntil: 0, healthy: false },
  guest: { auth: null, pausedUntil: 0, healthy: false },
}

function healthFor(authorization: string | null): HostHealth {
  const entry = hostHealth[authorization ? 'session' : 'guest']
  if (entry.auth !== authorization) {
    entry.auth = authorization
    entry.pausedUntil = 0
    entry.healthy = false
  }
  return entry
}

function pauseHost(authorization: string | null) {
  const entry = healthFor(authorization)
  entry.pausedUntil = Date.now() + HOST_BACKOFF_MS
  entry.healthy = false
}

function hostPaused(authorization: string | null) {
  return Date.now() < healthFor(authorization).pausedUntil
}

function hostHealthy(authorization: string | null) {
  return healthFor(authorization).healthy
}

function isHostFailure(status: number) {
  return status === 401 || status === 403 || status === 429 || status >= 500
}

async function hostFetch(url: string, authorization: string | null, body: unknown, timeoutMs: number) {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authorization ? { Authorization: authorization } : {}),
      },
      body: JSON.stringify(body),
      signal: timeoutSignal(timeoutMs),
    })
  } catch (error) {
    pauseHost(authorization)
    throw error
  }
  if (response.ok) {
    const entry = healthFor(authorization)
    entry.healthy = true
    entry.pausedUntil = 0
  } else if (isHostFailure(response.status)) pauseHost(authorization)
  return response
}

/** True while this session has not yet had an answer from the owned host. */
export async function isOwnedHostUnverified(): Promise<boolean> {
  const authorization = await authHeader()
  return !hostHealthy(authorization) && !hostPaused(authorization)
}

async function postAssist<T>(
  base: string,
  action: string,
  authorization: string | null,
  body: unknown,
): Promise<T> {
  const imageAction =
    action === 'listing_draft_from_image' || action === 'moderate_image' || action === 'describe_search_image'
  const response = await hostFetch(`${base}/v1/assist`, authorization, body, imageAction ? 45000 : 20000)
  const payload = (await response.json().catch(() => null)) as { error?: string } | null
  if (!response.ok) {
    throw new Error(readableAiError(payload?.error || 'SHERPA is unavailable right now.'))
  }
  if (payload && typeof payload === 'object' && payload.error) {
    throw new Error(readableAiError(payload.error))
  }
  return payload as T
}

/**
 * Starts `secondary` if `primary` fails or is still pending after `delayMs`,
 * and settles with whichever succeeds first.
 */
export function hedgeRequest<T>(
  primary: Promise<T>,
  secondary: () => Promise<T>,
  delayMs: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false
    let fallback: Promise<T> | null = null
    const succeed = (value: T) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    const startFallback = () => {
      if (!fallback) {
        fallback = Promise.resolve().then(secondary)
        fallback.then(succeed, () => {})
      }
      return fallback
    }
    const timer = setTimeout(startFallback, delayMs)
    primary.then(succeed, (error: unknown) => {
      clearTimeout(timer)
      startFallback().catch(() => {
        if (settled) return
        settled = true
        reject(error)
      })
    })
  })
}

/** Calls the owned service. Returns null when it is not configured. Throws when the call fails. */
export async function invokeOwnedAssist<T>(body: Record<string, unknown>): Promise<T | null> {
  const base = ownedAiServiceUrl()
  if (!base || !usesOwnedAiAction(String(body.action ?? ''))) return null
  const authorization = await authHeader()
  const action = String(body.action ?? '')
  if (!authorization && !GUEST_ACTIONS.has(action)) return null

  const requestBody = withAiLanguage(body)
  const anonymousOk = !!authorization && ANONYMOUS_OK_ACTIONS.has(action)
  if (hostPaused(authorization)) {
    // Skip straight to the caller's fallback while the host keeps failing.
    return anonymousOk ? postAssist<T>(base, action, null, requestBody) : null
  }
  const request = postAssist<T>(base, action, authorization, requestBody)
  if (!anonymousOk) return request
  const anonymous = () => postAssist<T>(base, action, null, requestBody)
  if (!hostHealthy(authorization)) return hedgeRequest(request, anonymous, ANONYMOUS_HEDGE_MS)
  return request.catch(() => anonymous())
}

export async function idsFromOwnedRank(options: {
  product?: string
  kind: OwnedRankKind
  listingId?: string | null
  excludeIds?: string[]
  limit?: number
  message?: string
}): Promise<string[] | null> {
  const base = ownedAiServiceUrl()
  if (!base) return null
  const authorization = await authHeader()
  if (!authorization && !GUEST_RANK.has(options.kind)) return null
  // Let callers fall back immediately while the rank service is rejecting us.
  if (hostPaused(authorization)) return null

  const response = await hostFetch(
    `${base}/v1/rank`,
    authorization,
    {
      product: options.product ?? 'commerce',
      kind: options.kind,
      listingId: options.listingId ?? null,
      excludeIds: options.excludeIds ?? [],
      limit: options.limit ?? 12,
      message: options.message ?? '',
    },
    RANK_TIMEOUT_MS,
  )
  if (!response.ok) return null
  const payload = (await response.json().catch(() => null)) as { ids?: unknown } | null
  if (!payload || !Array.isArray(payload.ids)) return null
  const ids = payload.ids.map((id) => String(id)).filter(Boolean)
  return ids.length ? ids : null
}
