/**
 * Plan a SHErpa turn: preview + confirmation for writes, reads without writes.
 */

import { authorizeSherpaTool } from '~/lib/ai/policy'
import { missingSherpaInput, planSherpaAction } from '~/lib/ai/planner'
import { persistSherpaWorkflow } from '~/lib/ai/persist'
import {
  actorIsStaff,
  buildListingPreview,
  buildShopPreview,
  executeSherpaRead,
  resolveSherpaActor,
} from '~/lib/ai/execute'
import { fetchListingDetail } from '~/commerce/lib/listing-loader'
import { getSherpaTool } from '~/lib/ai/tools'
import {
  cancelSherpaWorkflow,
  createSherpaWorkflow,
  expireStaleSherpaWorkflows,
  hydrateSherpaWorkflow,
  listPendingSherpaWorkflows,
  requestSherpaApproval,
  shopCreateIdempotencyKey,
  transitionSherpaWorkflow,
  updateSherpaWorkflowPreview,
  type SherpaPreview,
  type SherpaWorkflow,
} from '~/lib/ai/workflows'
import { loadPendingSherpaWorkflow } from '~/lib/ai/persist'

async function buildTurnPreview(
  planned: NonNullable<ReturnType<typeof planSherpaAction>>,
  input: { message: string; context?: Record<string, unknown> },
): Promise<SherpaPreview | null> {
  const tool = getSherpaTool(planned.tool)
  if (planned.tool === 'shop.create' || planned.tool === 'shop.draft') {
    return buildShopPreview({ message: input.message, shopName: planned.shopName })
  }
  if (planned.tool === 'product.save_draft') {
    return buildListingPreview({
      message: input.message,
      title: planned.listingTitle,
      description:
        typeof input.context?.listing_description === 'string'
          ? input.context.listing_description
          : undefined,
      imageDataUrl:
        typeof input.context?.listing_image_data_url === 'string'
          ? input.context.listing_image_data_url
          : null,
    })
  }
  if (tool?.write) {
    const bits = [
      planned.listingId ? `Listing ${planned.listingId}` : null,
      planned.quantity != null ? `Quantity ${planned.quantity}` : null,
      planned.price != null ? `Price ${planned.price}` : null,
      planned.shopDescription ? planned.shopDescription : null,
      planned.headline ? `Headline: ${planned.headline}` : null,
      planned.bio ? `Bio: ${planned.bio}` : null,
      planned.comment ? planned.comment : null,
      planned.title ? planned.title : null,
      planned.body && planned.tool !== 'meeting.create' ? planned.body : null,
    ].filter(Boolean)
    return {
      kind: 'generic',
      title: tool.description,
      body: bits.length
        ? `${bits.join('\n')}\nConfirm to continue. SHERPA will use your signed-in account.`
        : 'Confirm to continue. SHERPA will use your signed-in account.',
    }
  }
  return null
}

export async function prepareSherpaTurn(input: {
  message: string
  sessionId?: string | null
  context?: Record<string, unknown>
}): Promise<SherpaWorkflow | null> {
  const context = { ...(input.context ?? {}) }
  if (!context.listing_id && typeof context.listing_slug === 'string' && context.listing_slug.trim()) {
    const listing = await fetchListingDetail(context.listing_slug)
    if (listing.data?.id) context.listing_id = listing.data.id
  }
  const planned = planSherpaAction(input.message, context)
  if (!planned) return null

  const actor = await resolveSherpaActor()
  expireStaleSherpaWorkflows(actor.userId)
  const tool = getSherpaTool(planned.tool)
  const policy = authorizeSherpaTool(planned.tool, actor)
  const preview = await buildTurnPreview(planned, input)
  const missing = missingSherpaInput(planned)

  const workflow = createSherpaWorkflow({
    userId: actor.userId,
    sessionId: input.sessionId,
    tool: planned.tool,
    payload: {
      message: input.message,
      shopName: planned.shopName,
      listingId: planned.listingId,
      query: planned.query,
      quantity: planned.quantity,
      price: planned.price,
      shopDescription: planned.shopDescription,
      headline: planned.headline,
      bio: planned.bio,
      postId: planned.postId,
      jobId: planned.jobId,
      eventId: planned.eventId,
      groupId: planned.groupId,
      programId: planned.programId,
      programSlug: planned.programSlug,
      profileId: planned.profileId,
      profileHandle: planned.profileHandle,
      shopSlug: planned.shopSlug,
      chatId: planned.chatId,
      meetingId: planned.meetingId,
      comment: planned.comment,
      title: planned.title,
      body: planned.body,
      startAt: planned.startAt,
      companyName: planned.companyName,
      location: planned.location,
      product: context.product ?? input.context?.product,
    },
    preview,
    idempotencyKey:
      planned.tool === 'shop.create'
        ? shopCreateIdempotencyKey(preview && preview.kind === 'shop' ? preview.name : planned.shopName || '')
        : planned.tool === 'shop.update'
          ? `shop.update:${actor.shopId || 'none'}:${planned.shopDescription || ''}`
          : planned.tool === 'inventory.update'
            ? `inventory.update:${planned.listingId || ''}:${planned.quantity ?? ''}`
            : planned.tool === 'price.update'
              ? `price.update:${planned.listingId || ''}:${planned.price ?? ''}`
              : null,
  })

  if (missing) {
    const waiting = transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_INPUT', {
      preview,
      error: missing,
    })
    await persistSherpaWorkflow(waiting)
    return waiting
  }

  if (tool?.write) {
    if (!actor.userId) {
      return transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_INPUT', {
        preview,
        error: 'Sign in to confirm this action.',
      })
    }
    if (!policy.ok) {
      const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
        preview,
        error: policy.reason,
      })
      await persistSherpaWorkflow(failed)
      return failed
    }
    requestSherpaApproval(workflow.id, actor.userId)
    const waiting = transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_APPROVAL', { preview })
    await persistSherpaWorkflow(waiting)
    return waiting
  }

  if (!policy.ok) {
    if (!actor.userId && policy.reason === 'Sign in to continue with this action.') {
      const waiting = transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_INPUT', {
        preview,
        error: 'Sign in to see this on your account.',
      })
      await persistSherpaWorkflow(waiting)
      return waiting
    }
    const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
      preview,
      error: policy.reason,
    })
    await persistSherpaWorkflow(failed)
    return failed
  }

  try {
    const result = await executeSherpaRead(workflow, actor)
    const completed = transitionSherpaWorkflow(workflow.id, 'COMPLETED', { result })
    await persistSherpaWorkflow(completed)
    return completed
  } catch (error) {
    return transitionSherpaWorkflow(workflow.id, 'FAILED', {
      error: error instanceof Error ? error.message : 'Could not finish that lookup.',
    })
  }
}

export async function resumeSherpaWorkflow(): Promise<SherpaWorkflow | null> {
  const actor = await resolveSherpaActor()
  const expired = expireStaleSherpaWorkflows(actor.userId)
  for (const row of expired) await persistSherpaWorkflow(row)
  const local = listPendingSherpaWorkflows(actor.userId)[0]
  if (local) return local
  if (!actor.userId) return null
  const remote = await loadPendingSherpaWorkflow(actor.userId)
  if (remote?.approval && remote.approval.expiresAt <= Date.now()) {
    const expiredRemote = { ...remote, state: 'EXPIRED' as const, error: 'That confirmation expired. Ask again.' }
    hydrateSherpaWorkflow(expiredRemote)
    await persistSherpaWorkflow(expiredRemote)
    return null
  }
  if (remote) hydrateSherpaWorkflow(remote)
  return remote
}

export async function cancelSherpaTurn(id: string): Promise<SherpaWorkflow> {
  const next = cancelSherpaWorkflow(id)
  await persistSherpaWorkflow(next)
  return next
}

export async function editSherpaTurnPreview(
  id: string,
  preview: SherpaPreview,
): Promise<SherpaWorkflow> {
  const next = updateSherpaWorkflowPreview(id, preview)
  await persistSherpaWorkflow(next)
  return next
}

export { actorIsStaff }
