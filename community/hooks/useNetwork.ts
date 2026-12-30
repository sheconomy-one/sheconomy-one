import { useCallback, useEffect, useRef, useState } from 'react'

import {
  removeConnection,
  respondToConnection,
  sendConnectionRequest,
  type NetworkMember,
} from '~/community/lib/network'
import {
  fetchNetworkSummaryCached,
  invalidateNetworkSummary,
  peekNetworkSummary,
} from '~/community/lib/network-summary-cache'
import { INVALIDATION_TOPICS } from '~/lib/cache/invalidation'
import { useAutoRefresh } from '~/lib/cache/useAutoRefresh'
import { useSupabase } from '~/providers/SupabaseProvider'

export function useNetwork() {
  const { user, isLoading: authLoading } = useSupabase()
  const userId = user?.id ?? null
  const cached = userId ? peekNetworkSummary(userId) : null
  const [connections, setConnections] = useState<NetworkMember[]>(cached?.connections ?? [])
  const [pendingReceived, setPendingReceived] = useState<NetworkMember[]>(
    cached?.pendingReceived ?? [],
  )
  const [pendingSent, setPendingSent] = useState<NetworkMember[]>(cached?.pendingSent ?? [])
  const [suggestions, setSuggestions] = useState<NetworkMember[]>(cached?.suggestions ?? [])
  const [isLoading, setIsLoading] = useState(!cached)
  const [error, setError] = useState<string | null>(cached?.error ?? null)
  const [actionUserId, setActionUserId] = useState<string | null>(null)
  const hasDataRef = useRef(!!cached)
  hasDataRef.current =
    connections.length + pendingReceived.length + pendingSent.length + suggestions.length > 0

  const load = useCallback(async () => {
    if (!userId) {
      setConnections([])
      setPendingReceived([])
      setPendingSent([])
      setSuggestions([])
      setIsLoading(false)
      hasDataRef.current = false
      return
    }

    if (!hasDataRef.current) setIsLoading(true)
    setError(null)

    try {
      const summary = await fetchNetworkSummaryCached(userId)
      setConnections(summary.connections)
      setPendingReceived(summary.pendingReceived)
      setPendingSent(summary.pendingSent)
      setSuggestions(summary.suggestions)
      setError(summary.error)
      hasDataRef.current = true
    } catch {
      setError('Could not load your network')
    } finally {
      setIsLoading(false)
    }
  }, [userId])

  useEffect(() => {
    if (authLoading) return
    load()
  }, [authLoading, load])

  useAutoRefresh(userId ? [INVALIDATION_TOPICS.communityNetwork] : null, () => {
    if (!userId) return
    invalidateNetworkSummary(userId)
    void load()
  })

  const connect = useCallback(
    async (member: NetworkMember) => {
      if (!userId) return { error: 'Sign in to connect' }

      setActionUserId(member.user_id)
      const result = await sendConnectionRequest(userId, member.user_id)
      setActionUserId(null)

      if (!result.error) {
        invalidateNetworkSummary(userId)
        setSuggestions((items) => items.filter((item) => item.user_id !== member.user_id))
        setPendingSent((items) => [
          ...items,
          {
            ...member,
            connection_id: result.connectionId,
            connection_status: 'pending',
            is_sender: true,
          },
        ])
      }

      return result
    },
    [userId],
  )

  const acceptInvitation = useCallback(async (member: NetworkMember) => {
    if (!member.connection_id) return { error: 'Missing connection' }

    setActionUserId(member.user_id)
    const result = await respondToConnection(member.connection_id, 'accepted')
    if (!result.error && user?.id) {
      const { ensureFollowing } = await import('~/community/lib/follow-connect-link')
      await ensureFollowing(user.id, member.user_id)
    }
    setActionUserId(null)

    if (!result.error) {
      if (user?.id) invalidateNetworkSummary(user.id)
      setPendingReceived((items) => items.filter((item) => item.user_id !== member.user_id))
      setConnections((items) => [
        ...items,
        { ...member, connection_status: 'accepted', is_sender: false },
      ])
    }

    return result
  }, [user?.id])

  const ignoreInvitation = useCallback(async (member: NetworkMember) => {
    if (!member.connection_id) return { error: 'Missing connection' }

    setActionUserId(member.user_id)
    const result = await respondToConnection(member.connection_id, 'rejected')
    setActionUserId(null)

    if (!result.error) {
      setPendingReceived((items) => items.filter((item) => item.user_id !== member.user_id))
    }

    return result
  }, [])

  // Remove an accepted connection (disconnect).
  const disconnect = useCallback(async (member: NetworkMember) => {
    if (!member.connection_id) return { error: 'Missing connection' }

    setActionUserId(member.user_id)
    const result = await removeConnection(member.connection_id)
    setActionUserId(null)

    if (!result.error) {
      setConnections((items) => items.filter((item) => item.user_id !== member.user_id))
    }

    return result
  }, [])

  // Withdraw a still-pending outgoing request.
  const withdrawInvitation = useCallback(async (member: NetworkMember) => {
    if (!member.connection_id) return { error: 'Missing connection' }

    setActionUserId(member.user_id)
    const result = await removeConnection(member.connection_id)
    setActionUserId(null)

    if (!result.error) {
      setPendingSent((items) => items.filter((item) => item.user_id !== member.user_id))
    }

    return result
  }, [])

  return {
    user,
    isAuthenticated: !!user,
    isLoading: authLoading || isLoading,
    error,
    connections,
    pendingReceived,
    pendingSent,
    suggestions,
    actionUserId,
    connect,
    acceptInvitation,
    ignoreInvitation,
    disconnect,
    withdrawInvitation,
    reload: load,
  }
}
