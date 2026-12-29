/** Guards that keep SHErpa chat on a real assistant answer. */

export function wantsSherpaCapabilityOverview(message: string): boolean {
  return /\b(what can you (?:do|help)|what can sherpa|list (?:your )?capabilities|help a buyer|help a seller|buyer and a seller|entire features)\b/i.test(
    message,
  )
}

/** Owned-host catalog templates are not a conversation answer. */
export function isCatalogStyleSherpaAnswer(answer: string): boolean {
  const text = answer.replace(/\s+/g, ' ').trim()
  if (!text) return false
  if (/\b(close match from the catalog|here'?s a close match|here is a close match)\b/i.test(text)) {
    return true
  }
  if (/^on\s+\S.{0,90}:\s*best seller\b/i.test(text)) return true
  return false
}

export function isUsableLiveSherpaChat(
  result:
    | {
        answer?: unknown
        sessionId?: unknown
      }
    | null
    | undefined,
  message: string,
): boolean {
  if (!result || typeof result.answer !== 'string' || !result.answer.trim()) return false
  if (typeof result.sessionId !== 'string' || !result.sessionId.trim()) return false
  if (isCatalogStyleSherpaAnswer(result.answer)) return false
  if (
    wantsSherpaCapabilityOverview(message) &&
    !/\b(buy|buyer|shop|sell|seller|order|cart|community|class|co-?work|chat)\b/i.test(result.answer)
  ) {
    return false
  }
  return true
}
