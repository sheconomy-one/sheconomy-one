import { supabaseConfig } from '~/lib/supabase/env'
import type { SsrMemoryCacheEntry } from '~/lib/ssr/ssr-memory-cache'

/**
 * Shared SSR cache in Upstash Redis (REST), behind each loader's in-memory
 * cache. Cold Vercel instances read what a warm instance already fetched
 * instead of querying Supabase again. Every failure degrades to a miss.
 */

const READ_TIMEOUT_MS = 300
const WRITE_TIMEOUT_MS = 1_500
const SHARED_TTL_SECONDS = 24 * 60 * 60
const MAX_PAYLOAD_BYTES = 900_000

type RedisConfig = { url: string; token: string }

// Dynamic keys keep bundlers from ever inlining the server-only token.
function serverEnv(name: string): string | undefined {
  if (typeof process === 'undefined' || !process.env) return undefined
  const value = process.env[name]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function redisConfig(): RedisConfig | null {
  if (typeof window !== 'undefined') return null
  const url = serverEnv('KV_REST_API_URL') ?? serverEnv('UPSTASH_REDIS_REST_URL')
  const token = serverEnv('KV_REST_API_TOKEN') ?? serverEnv('UPSTASH_REDIS_REST_TOKEN')
  if (!url || !token) return null
  return { url: url.replace(/\/$/, ''), token }
}

export function isSharedSsrCacheEnabled(): boolean {
  return redisConfig() !== null
}

/** One store may serve every environment, so keys carry the database and build. */
export function sharedSsrCacheKey(key: string): string {
  const build = (serverEnv('VERCEL_GIT_COMMIT_SHA') ?? 'local').slice(0, 12)
  return `ssr:v1:${supabaseConfig.projectId}:${build}:${key}`
}

async function redisCommand(
  config: RedisConfig,
  command: (string | number)[],
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const body = (await res.json()) as { result?: unknown }
    return body?.result ?? null
  } finally {
    clearTimeout(timer)
  }
}

export async function readSharedSsrCache<T>(key: string): Promise<SsrMemoryCacheEntry<T> | null> {
  const config = redisConfig()
  if (!config) return null
  try {
    const raw = await redisCommand(config, ['GET', sharedSsrCacheKey(key)], READ_TIMEOUT_MS)
    if (typeof raw !== 'string') return null
    const parsed = JSON.parse(raw) as SsrMemoryCacheEntry<T>
    if (!parsed || typeof parsed.at !== 'number' || parsed.result === undefined) return null
    return parsed
  } catch {
    return null
  }
}

export function writeSharedSsrCache<T>(key: string, entry: SsrMemoryCacheEntry<T>): void {
  const config = redisConfig()
  if (!config) return
  let payload: string
  try {
    payload = JSON.stringify(entry)
  } catch {
    return
  }
  if (payload.length > MAX_PAYLOAD_BYTES) return
  void redisCommand(
    config,
    ['SET', sharedSsrCacheKey(key), payload, 'EX', SHARED_TTL_SECONDS],
    WRITE_TIMEOUT_MS,
  ).catch(() => {})
}
