/**
 * Staff-only SHErpa control-centre reads. Never returns another user's chat.
 */

import { SHERPA_BLOCKED_TOOLS, SHERPA_TOOLS, SHERPA_TOOL_NAMES } from '~/lib/ai/tools'
import { supabase } from '~/lib/supabase'

export type SherpaAdminWorkflowRow = {
  id: string
  tool_name: string
  state: string
  error: string | null
  updated_at: string
}

export function listSherpaAdminTools() {
  return SHERPA_TOOL_NAMES.map((name) => SHERPA_TOOLS[name])
}

export function listSherpaAdminBlockedTools() {
  return [...SHERPA_BLOCKED_TOOLS]
}

export async function listOwnSherpaWorkflows(userId: string): Promise<{
  rows: SherpaAdminWorkflowRow[]
  error: string | null
}> {
  try {
    const query = (
      supabase as unknown as {
        from: (table: string) => {
          select: (columns: string) => {
            eq: (column: string, value: string) => {
              order: (
                column: string,
                options?: { ascending?: boolean },
              ) => {
                limit: (count: number) => Promise<{
                  data: SherpaAdminWorkflowRow[] | null
                  error: { message: string } | null
                }>
              }
            }
          }
        }
      }
    ).from('sherpa_workflows')
    const { data, error } = await query
      .select('id, tool_name, state, error, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(20)
    if (error) return { rows: [], error: error.message }
    return { rows: data ?? [], error: null }
  } catch (error) {
    return {
      rows: [],
      error: error instanceof Error ? error.message : 'Could not load workflows.',
    }
  }
}
