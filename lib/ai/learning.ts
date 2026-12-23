import { supabase } from '~/lib/supabase'
import type { AiProduct, AiSuggestion } from '~/lib/ai/types'

export type SherpaLearningSurface =
  | 'tab'
  | 'comment'
  | 'post'
  | 'listing'
  | 'chat'
  | 'meeting'
  | 'shop'

export type SherpaLearningSignal =
  | 'accepted'
  | 'shown'
  | 'dismissed'
  | 'drafted'
  | 'helpful'
  | 'not_helpful'

export type SherpaLearningEvent = {
  surface: SherpaLearningSurface
  signal: SherpaLearningSignal
  suggestionText?: string | null
  suggestionId?: string | null
  product?: AiProduct | string | null
  contextPage?: string | null
}

type LooseQuery = {
  insert: (values: Record<string, unknown>) => Promise<{ error?: { message?: string } | null }>
  select: (columns: string) => LooseQuery
  eq: (column: string, value: unknown) => LooseQuery
  in: (column: string, values: unknown[]) => LooseQuery
  order: (column: string, options?: { ascending?: boolean }) => LooseQuery
  limit: (count: number) => Promise<{ data: Array<Record<string, unknown>> | null; error?: unknown }>
}

const memoryAccepted = new Map<string, string[]>()

function learningTable(): LooseQuery {
  return (supabase as unknown as { from: (table: string) => LooseQuery }).from(
    'sherpa_learning_events',
  )
}

function memoryKey(surface: SherpaLearningSurface): string {
  return surface
}

function normalizeText(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240)
}

function rememberAccepted(surface: SherpaLearningSurface, text: string) {
  if (!text) return
  const key = memoryKey(surface)
  const prev = memoryAccepted.get(key) ?? []
  memoryAccepted.set(key, [text, ...prev.filter((row) => row !== text)].slice(0, 24))
}

function overlapScore(candidate: string, accepted: string[]): number {
  const needle = candidate.toLowerCase()
  if (!needle) return 0
  let score = 0
  for (const [index, row] of accepted.entries()) {
    const hay = row.toLowerCase()
    if (!hay) continue
    if (hay === needle) score += 8 - Math.min(index, 6)
    else if (needle.includes(hay) || hay.includes(needle)) score += 4 - Math.min(index, 3)
    else {
      const words = hay.split(' ').filter((word) => word.length > 3)
      if (words.some((word) => needle.includes(word))) score += 1
    }
  }
  return score
}

function suggestionScore(row: AiSuggestion): number {
  const success = typeof row.success_rate === 'number' ? row.success_rate : 0.5
  const usage = typeof row.usage_count === 'number' ? row.usage_count : 0
  const priority = typeof row.priority === 'number' ? row.priority : 50
  return success * 4 + Math.log1p(Math.max(0, usage)) * 0.6 - priority * 0.02
}

export function rankTextSuggestions(suggestions: string[], accepted: string[]): string[] {
  return [...suggestions]
    .map((text, index) => ({ text, index, score: overlapScore(text, accepted) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.text)
}

export function rankAiSuggestions(
  suggestions: AiSuggestion[],
  accepted: string[] = [],
): AiSuggestion[] {
  return [...suggestions]
    .map((row, index) => ({
      row,
      index,
      score: suggestionScore(row) + overlapScore(row.suggestion_text, accepted),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.row)
}

export function mergeSuggestionChips(
  remote: AiSuggestion[],
  local: Array<{ id: string; suggestion_text: string; suggestion_action: string }>,
): AiSuggestion[] {
  const seen = new Set<string>()
  const merged: AiSuggestion[] = []
  for (const row of [...remote, ...local]) {
    const key = normalizeText(row.suggestion_text).toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    merged.push({
      id: row.id,
      suggestion_text: row.suggestion_text,
      suggestion_action: row.suggestion_action,
      product: 'product' in row ? row.product : undefined,
      context_page: 'context_page' in row ? row.context_page : undefined,
      icon_name: 'icon_name' in row ? row.icon_name : undefined,
      priority: 'priority' in row ? row.priority : undefined,
      usage_count: 'usage_count' in row ? row.usage_count : undefined,
      success_rate: 'success_rate' in row ? row.success_rate : undefined,
      href: 'href' in row ? row.href : undefined,
    })
  }
  return merged
}

export async function fetchAcceptedSuggestionTexts(
  surface: SherpaLearningSurface,
  limit = 12,
): Promise<string[]> {
  const cached = memoryAccepted.get(memoryKey(surface)) ?? []
  try {
    const { data: sessionData } = await supabase.auth.getSession()
    const userId = sessionData.session?.user.id
    if (!userId) return cached
    const result = await learningTable()
      .select('suggestion_text, signal')
      .eq('user_id', userId)
      .eq('surface', surface)
      .in('signal', ['accepted', 'drafted', 'helpful'])
      .order('created_at', { ascending: false })
      .limit(limit)
    const rows = (result.data ?? [])
      .map((row) => normalizeText(typeof row.suggestion_text === 'string' ? row.suggestion_text : ''))
      .filter(Boolean)
    const merged = [...rows, ...cached.filter((text) => !rows.includes(text))].slice(0, limit)
    memoryAccepted.set(memoryKey(surface), merged)
    return merged
  } catch {
    return cached
  }
}

export async function recordSherpaLearning(event: SherpaLearningEvent): Promise<void> {
  const text = normalizeText(event.suggestionText)
  if (event.signal === 'accepted' || event.signal === 'drafted' || event.signal === 'helpful') {
    rememberAccepted(event.surface, text)
  }

  try {
    const { data } = await supabase.auth.getSession()
    const userId = data.session?.user.id
    if (!userId) return
    await learningTable().insert({
      user_id: userId,
      surface: event.surface,
      product: event.product ?? null,
      context_page: event.contextPage ?? null,
      signal: event.signal,
      suggestion_id: event.suggestionId ?? null,
      suggestion_text: text || null,
    })
  } catch {
    // Learning is best-effort. Suggestions still work if the table is missing.
  }
}

export async function recordSmartSuggestionFeedback(
  suggestionId: string,
  helpful = true,
): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(suggestionId)) return
  try {
    await (
      supabase as unknown as {
        rpc: (
          name: string,
          args: Record<string, unknown>,
        ) => Promise<{ error?: { message?: string } | null }>
      }
    ).rpc('record_smart_suggestion_feedback', {
      p_suggestion_id: suggestionId,
      p_helpful: helpful,
    })
  } catch {
    // Owned/edge feedback still runs separately.
  }
}
