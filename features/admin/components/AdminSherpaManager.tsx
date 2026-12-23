import { useEffect, useState } from 'react'

import {
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useProfile } from '~/hooks/useProfile'
import {
  listOwnSherpaWorkflows,
  listSherpaAdminBlockedTools,
  listSherpaAdminTools,
  type SherpaAdminWorkflowRow,
} from '~/lib/ai/admin-console'
import { useAppUi } from '~/lib/theme/useAppUi'

export function AdminSherpaManager() {
  const ui = useAppUi()
  const { isDesktop, safeBottom } = useAppLayout()
  const { profile } = useProfile()
  const [rows, setRows] = useState<SherpaAdminWorkflowRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const tools = listSherpaAdminTools()
  const blocked = listSherpaAdminBlockedTools()

  useEffect(() => {
    const userId = profile?.id
    if (!userId) {
      setLoading(false)
      return
    }
    void listOwnSherpaWorkflows(userId).then((result) => {
      setRows(result.rows)
      setError(result.error)
      setLoading(false)
    })
  }, [profile?.id])

  return (
    <YStack
      flex={1}
      gap="$4"
      paddingHorizontal={isDesktop ? '$6' : '$4'}
      paddingTop={isDesktop ? '$6' : '$4'}
      paddingBottom={safeBottom + 24}
    >
      <YStack gap="$1">
        <Text fontSize={isDesktop ? 26 : 22} fontWeight="800" color={ui.text}>
          SHErpa control centre
        </Text>
        <Text fontSize={14} color={ui.textSecondary}>
          Staff-only registry of confirmed tools. Private chats from other accounts stay hidden.
        </Text>
      </YStack>

      <YStack gap="$2">
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          Tools
        </Text>
        {tools.map((tool) => (
          <XStack key={tool.name} justifyContent="space-between" gap="$3" flexWrap="wrap">
            <Text fontSize={13} color={ui.text}>
              {tool.name}
            </Text>
            <Text fontSize={12} color={ui.textMuted}>
              {`${tool.permission} · ${tool.risk}${tool.confirmationRequired ? ' · confirm' : ''}`}
            </Text>
          </XStack>
        ))}
      </YStack>

      <YStack gap="$2">
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          Blocked actions
        </Text>
        {blocked.map((name) => (
          <Text key={name} fontSize={13} color={ui.textMuted}>
            {`${name} stays on the existing secure screen.`}
          </Text>
        ))}
      </YStack>

      <YStack gap="$2">
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          Your recent workflows
        </Text>
        {loading ? <Spinner /> : null}
        {error ? (
          <Text fontSize={13} color={ui.textMuted}>
            Workflow history is unavailable right now.
          </Text>
        ) : null}
        {!loading && !rows.length ? (
          <Text fontSize={13} color={ui.textMuted}>
            No SHErpa workflows for this staff account yet.
          </Text>
        ) : null}
        {rows.map((row) => (
          <YStack key={row.id} gap={2}>
            <Text fontSize={13} color={ui.text}>
              {`${row.tool_name} · ${row.state.replaceAll('_', ' ')}`}
            </Text>
            {row.error ? (
              <Text fontSize={12} color={ui.danger}>
                {row.error}
              </Text>
            ) : null}
          </YStack>
        ))}
      </YStack>
    </YStack>
  )
}
