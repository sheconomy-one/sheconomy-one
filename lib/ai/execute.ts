/**
 * Execute confirmed SHErpa tools through existing SHEconomy APIs, then verify.
 */

import { fetchCustomerOrderHistory } from '~/commerce/lib/buyer-account'
import {
  addListingToCart,
  fetchCartItems,
  getOrCreateCart,
  removeCartItem,
  updateCartItemQuantity,
} from '~/commerce/lib/cart'
import { resolveCartActor } from '~/commerce/lib/cart-rpc-fetch'
import { searchListingsPage } from '~/commerce/lib/commerce'
import { fetchAvailableOffers } from '~/commerce/lib/discounts'
import { addWishlistItem, fetchWishlistListingIds, removeWishlistItem } from '~/commerce/lib/wishlist'
import { canAccessStaffConsole } from '~/features/admin/staff-console'
import { draftListingFromImage, draftShopWithAi } from '~/lib/ai/client'
import {
  persistIdempotency,
  persistSherpaWorkflow,
  readPersistedIdempotency,
} from '~/lib/ai/persist'
import { authorizeSherpaTool, trustedShopId, trustedUserId, type SherpaActor } from '~/lib/ai/policy'
import { getSherpaTool, listSherpaCapabilities } from '~/lib/ai/tools'
import { updateListing } from '~/lib/listing/listing.service'
import { getProfile, updateProfile } from '~/lib/profile/profile.service'
import {
  executeSherpaDomainRead,
  isSherpaDomainRead,
  isSherpaDomainWrite,
  runSherpaDomainWrite,
  verifySherpaDomainWrite,
} from '~/lib/ai/domain-execute'
import {
  consumeSherpaApproval,
  getSherpaWorkflow,
  readIdempotentResult,
  rememberIdempotentResult,
  shopCreateIdempotencyKey,
  transitionSherpaWorkflow,
  type SherpaListingPreview,
  type SherpaShopPreview,
  type SherpaWorkflow,
} from '~/lib/ai/workflows'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { createSupportTicket } from '~/lib/help/support'
import type { HelpProduct } from '~/lib/help/types'
import { listingPublishOrchestrator } from '~/lib/listing/listing-publish.orchestrator'
import { LISTING_TYPES } from '~/lib/listing/listing.type'
import type { UserRole } from '~/lib/profile/profile.type'
import {
  checkShopNameAvailability,
  createShop,
  getMyShop,
  getShopById,
  getShopDashboard,
  updateShop,
} from '~/lib/shop/shop.service'
import { DEFAULT_SHOP_CURRENCY } from '~/lib/shop/shop.type'
import { supabase } from '~/lib/supabase'

export async function resolveSherpaActor(): Promise<SherpaActor> {
  const { data } = await supabase.auth.getUser()
  const userId = data.user?.id ?? null
  if (!userId) return { userId: null, role: null, shopId: null }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  const shop = await getMyShop(userId)
  return {
    userId,
    role: (profile?.role as UserRole | undefined) ?? null,
    shopId: shop.data?.id ?? null,
  }
}

function isListingDraftCommand(message: string): boolean {
  return /\b(save|create|add)\b.{0,40}\b(listing|product)( draft)?\b/i.test(message)
}

function draftListingFromText(
  message: string,
  titleHint?: string,
  descriptionHint?: string,
): SherpaListingPreview {
  const cleaned = message.replace(/\s+/g, ' ').trim()
  const title = (titleHint || cleaned.split(/[.!?]/)[0] || 'Draft listing').trim().slice(0, 120)
  const description = (
    descriptionHint?.trim() ||
    (isListingDraftCommand(cleaned) ? title : cleaned)
  ).slice(0, 4000)
  return {
    kind: 'listing',
    title,
    description,
    tags: [],
    price: null,
    verifiedFields: ['title', 'description'],
    inferredFields: [],
    listingType: 'physical',
  }
}

export async function buildShopPreview(input: {
  message: string
  shopName?: string
}): Promise<SherpaShopPreview> {
  let name = input.shopName?.trim() || ''
  let description = ''
  try {
    const draft = await draftShopWithAi({
      prompt: input.message,
      currentName: name || null,
    })
    if (!name) name = draft.names[0] ?? ''
    description = draft.description
  } catch {
    description = input.message.trim().slice(0, 1000)
  }
  if (!name) name = 'My SHEconomy Shop'
  if (!description.trim() || description.trim() === input.message.trim()) {
    description = `${name} is a SHEconomy shop. Add your own story before you publish listings.`
  }
  const availability = await checkShopNameAvailability(name)
  return {
    kind: 'shop',
    name,
    description,
    categories: [],
    currency: DEFAULT_SHOP_CURRENCY,
    nameAvailable: availability.data?.available ?? null,
    checklist: [
      { id: 'name', label: 'Shop name', done: Boolean(name) },
      { id: 'description', label: 'Description', done: Boolean(description) },
      { id: 'currency', label: `Currency ${DEFAULT_SHOP_CURRENCY}`, done: true },
      { id: 'confirm', label: 'Your confirmation', done: false },
      { id: 'verify', label: 'Saved shop verified', done: false },
    ],
  }
}

export async function buildListingPreview(input: {
  message: string
  title?: string
  description?: string
  imageDataUrl?: string | null
}): Promise<SherpaListingPreview> {
  if (input.imageDataUrl) {
    try {
      const draft = await draftListingFromImage({ dataUrl: input.imageDataUrl })
      return {
        kind: 'listing',
        title: draft.title,
        description: draft.description,
        tags: draft.tags,
        price: draft.suggestedPriceInr,
        verifiedFields: ['title', 'description'],
        inferredFields: draft.suggestedPriceInr ? ['price'] : [],
        listingType: 'physical',
      }
    } catch {
      // Fall through to the seller’s own words.
    }
  }
  return draftListingFromText(input.message, input.title, input.description)
}

async function verifyShop(shopId: string, userId: string) {
  const shop = await getShopById(shopId)
  if (!shop.success || !shop.data) return { ok: false as const, error: 'Shop was not saved.' }
  if (shop.data.user_id !== userId) return { ok: false as const, error: 'Shop owner did not match.' }
  return { ok: true as const, shop: shop.data }
}

async function verifyListingDraft(listingId: string, shopId: string) {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, listing_status, is_active, shop_id')
    .eq('id', listingId)
    .maybeSingle()
  if (error || !data) return { ok: false as const, error: 'Listing draft was not saved.' }
  if (data.shop_id !== shopId) return { ok: false as const, error: 'Listing shop did not match.' }
  if (data.listing_status !== 'draft' || data.is_active) {
    return { ok: false as const, error: 'Listing was not kept as a draft.' }
  }
  return { ok: true as const, listing: data }
}

async function ownedCart(userId: string | null) {
  const cartActor = await resolveCartActor(userId)
  const { cart, error } = await getOrCreateCart({
    userId: cartActor.userId,
    sessionId: cartActor.sessionId,
  })
  if (error || !cart?.id) throw new Error(error || 'Could not open the cart.')
  return { cart, cartActor }
}

async function ownedCartItem(userId: string | null, listingId: string) {
  const { cart } = await ownedCart(userId)
  const items = await fetchCartItems(cart.id)
  if (items.error) throw new Error(items.error)
  const item = items.items.find((row) => row.listing_id === listingId && !row.saved_for_later)
  if (!item) throw new Error('That listing is not in your cart.')
  return { cart, item }
}

async function ownedListing(listingId: string, shopId: string) {
  const { data, error } = await supabase
    .from('listings')
    .select('id, title, shop_id, quantity, stock, price, listing_status')
    .eq('id', listingId)
    .maybeSingle()
  if (error || !data) throw new Error('That listing was not found.')
  if (data.shop_id !== shopId) throw new Error('That listing is not in your shop.')
  return data
}

export async function executeSherpaRead(workflow: SherpaWorkflow, actor: SherpaActor) {
  const userId = trustedUserId(actor)
  if (isSherpaDomainRead(workflow.tool)) {
    return executeSherpaDomainRead(workflow, actor)
  }
  switch (workflow.tool) {
    case 'capabilities.list':
      return {
        tools: listSherpaCapabilities({
          authenticated: Boolean(userId),
          seller: Boolean(trustedShopId(actor)),
          staff: actorIsStaff(actor),
        }).map((tool) => tool.name),
        blocked: [
          'payment.charge',
          'refund.issue',
          'payout.send',
          'listing.publish',
          'message.send',
          'account.delete',
          'kyc.submit',
          'admin.ban',
        ],
      }
    case 'shop.check_name': {
      const name = String(workflow.input.shopName ?? '')
      const availability = await checkShopNameAvailability(name)
      return {
        available: availability.data?.available ?? false,
        name,
      }
    }
    case 'search.listings': {
      const query = String(workflow.input.query ?? workflow.input.message ?? '')
      const page = await searchListingsPage(query, 0, { pageSize: 4 })
      return { listingIds: page.items.map((item) => item.id), error: page.error }
    }
    case 'cart.view':
    case 'cart.open': {
      const { cart } = await ownedCart(userId)
      const items = await fetchCartItems(cart.id)
      return {
        cartId: cart.id,
        href: '/cart',
        items: items.items
          .filter((row) => !row.saved_for_later)
          .map((row) => ({
            id: row.id,
            listing_id: row.listing_id,
            title: row.title,
            quantity: row.quantity,
            unit_price: row.unit_price,
          })),
        error: items.error,
      }
    }
    case 'wishlist.view': {
      if (!userId) throw new Error('Sign in to view your wishlist.')
      const saved = await fetchWishlistListingIds(userId)
      return { listingIds: saved.listingIds.slice(0, 12), error: saved.error }
    }
    case 'coupon.list': {
      const offers = await fetchAvailableOffers()
      return {
        offers: offers.slice(0, 8).map((offer) => ({
          code: offer.code,
          name: offer.name,
          type: offer.type,
          value: offer.value,
        })),
      }
    }
    case 'order.lookup':
    case 'order.track': {
      if (!userId) throw new Error('Sign in to look up your orders.')
      const history = await fetchCustomerOrderHistory(userId)
      return {
        orders: history.orders.slice(0, 5).map((order) => ({
          order_number: order.order_number,
          order_status: order.order_status,
          tracking_numbers: order.tracking_numbers,
        })),
        error: history.error,
      }
    }
    case 'inventory.view': {
      const shopId = trustedShopId(actor)
      if (!shopId) throw new Error('Create a shop to view inventory.')
      const listingId = String(workflow.input.listingId ?? '')
      if (!listingId) throw new Error('Open a product to view its stock.')
      const listing = await ownedListing(listingId, shopId)
      return {
        listingId: listing.id,
        title: listing.title,
        quantity: listing.quantity ?? listing.stock ?? 0,
      }
    }
    case 'profile.view': {
      if (!userId) throw new Error('Sign in to view your profile.')
      const profile = await getProfile(userId)
      return {
        full_name: profile.data?.full_name ?? null,
        headline: profile.data?.headline ?? null,
        bio: profile.data?.bio ?? null,
        error: profile.error,
      }
    }
    case 'shop.health': {
      const shopId = trustedShopId(actor)
      if (!shopId) throw new Error('Create a shop to see shop health.')
      const dashboard = await getShopDashboard(shopId)
      return { shopId, dashboard: dashboard.data, error: dashboard.error }
    }
    default:
      return {}
  }
}

export async function confirmAndExecuteSherpaWorkflow(input: {
  workflowId: string
  approvalId: string
}): Promise<SherpaWorkflow> {
  const actor = await resolveSherpaActor()
  const userId = trustedUserId(actor)
  const workflow = getSherpaWorkflow(input.workflowId)
  if (!workflow) throw new Error('That action is no longer available.')
  if (!userId) throw new Error('Sign in to continue with this action.')

  const tool = getSherpaTool(workflow.tool)
  const policy = authorizeSherpaTool(workflow.tool, actor)
  if (!policy.ok) throw new Error(policy.reason ?? 'This action is not allowed.')
  if (!tool?.confirmationRequired) throw new Error('This action does not need confirmation.')

  const consumed = consumeSherpaApproval({
    approvalId: input.approvalId,
    userId,
    workflowId: workflow.id,
  })
  if (!consumed.ok) throw new Error(consumed.reason)

  transitionSherpaWorkflow(workflow.id, 'EXECUTING')
  try {
    const result = await runWriteTool(workflow, actor)
    transitionSherpaWorkflow(workflow.id, 'VERIFYING', { result })
    const verified = await verifyWrite(workflow, actor, result)
    if (!verified.ok) {
      const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
        result,
        error: verified.error,
      })
      await persistSherpaWorkflow(failed)
      return failed
    }
    const completed = transitionSherpaWorkflow(workflow.id, 'COMPLETED', {
      result: { ...result, verified: true },
      error: null,
    })
    await persistSherpaWorkflow(completed)
    return completed
  } catch (error) {
    const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
      error: toUserFacingError(error, 'SHERPA could not finish that action.'),
    })
    await persistSherpaWorkflow(failed)
    return failed
  }
}

async function runWriteTool(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
): Promise<Record<string, unknown>> {
  const userId = trustedUserId(actor)
  if (!userId) throw new Error('Sign in to continue with this action.')
  if (isSherpaDomainWrite(workflow.tool)) {
    return runSherpaDomainWrite(workflow, actor)
  }

  if (workflow.tool === 'shop.create') {
    const preview = workflow.preview?.kind === 'shop' ? workflow.preview : null
    const shopName = String(preview?.name ?? workflow.input.shopName ?? '').trim()
    const key = workflow.idempotencyKey || shopCreateIdempotencyKey(shopName)
    const cached =
      readIdempotentResult(userId, 'shop.create', key)?.result ??
      (await readPersistedIdempotency(userId, 'shop.create', key))
    if (cached?.shopId) return cached

    const existing = await getMyShop(userId)
    if (existing.data?.id && existing.data.shop_name?.trim().toLowerCase() === shopName.toLowerCase()) {
      const reused = { shopId: existing.data.id, shopName: existing.data.shop_name, reused: true }
      rememberIdempotentResult({ key, userId, tool: 'shop.create', result: reused })
      await persistIdempotency({ userId, tool: 'shop.create', key, result: reused })
      return reused
    }

    const created = await createShop(
      {
        shop_name: shopName,
        shop_description: preview?.description ?? '',
        shop_currency: preview?.currency ?? DEFAULT_SHOP_CURRENCY,
        shop_categories: preview?.categories ?? [],
      },
      userId,
    )
    if (!created.success || !created.data?.id) {
      throw new Error(created.error || 'Could not create the shop.')
    }
    const result = { shopId: created.data.id, shopName: created.data.shop_name }
    rememberIdempotentResult({ key, userId, tool: 'shop.create', result })
    await persistIdempotency({ userId, tool: 'shop.create', key, result })
    return result
  }

  if (workflow.tool === 'product.save_draft') {
    const shopId = trustedShopId(actor)
    if (!shopId) throw new Error('Create a shop before saving a listing draft.')
    const preview = workflow.preview?.kind === 'listing' ? workflow.preview : null
    if (!preview?.title) throw new Error('Add a listing title before saving.')
    const published = await listingPublishOrchestrator.publishListing(
      {
        shop_id: shopId,
        title: preview.title,
        description: preview.description,
        listing_type: LISTING_TYPES.PHYSICAL,
        price: preview.price ?? 0,
        tags: preview.tags,
      },
      { publishImmediately: false, rollbackOnFailure: true },
    )
    if (!published.success || !published.listing_id) {
      throw new Error(
        typeof published.error_details === 'string'
          ? published.error_details
          : 'Could not save the listing draft.',
      )
    }
    return { listingId: published.listing_id, shopId, title: preview.title }
  }

  if (workflow.tool === 'cart.add') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before adding it to the cart.')
    const cartActor = await resolveCartActor(userId)
    const { cart, error } = await getOrCreateCart({
      userId: cartActor.userId,
      sessionId: cartActor.sessionId,
    })
    if (error || !cart?.id) throw new Error(error || 'Could not open the cart.')
    const added = await addListingToCart({
      cartId: cart.id,
      listingId,
      asGuest: cartActor.asGuest,
    })
    if (added.error) throw new Error(added.error)
    return { listingId, cartId: cart.id }
  }

  if (workflow.tool === 'cart.update_quantity') {
    const listingId = String(workflow.input.listingId ?? '')
    const quantity = Number(workflow.input.quantity)
    if (!listingId) throw new Error('Open a product before changing cart quantity.')
    if (!Number.isFinite(quantity) || quantity < 0) throw new Error('Enter a valid quantity.')
    const { cart, item } = await ownedCartItem(userId, listingId)
    const updated = await updateCartItemQuantity(cart.id, item.id, quantity)
    if (updated.error) throw new Error(updated.error)
    return { listingId, cartId: cart.id, cartItemId: item.id, quantity }
  }

  if (workflow.tool === 'cart.remove') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before removing it from the cart.')
    const { cart, item } = await ownedCartItem(userId, listingId)
    const removed = await removeCartItem(cart.id, item.id)
    if (removed.error) throw new Error(removed.error)
    return { listingId, cartId: cart.id, cartItemId: item.id }
  }

  if (workflow.tool === 'wishlist.add') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before saving it.')
    const saved = await addWishlistItem(userId, listingId)
    if (saved.error) throw new Error(saved.error)
    return { listingId }
  }

  if (workflow.tool === 'wishlist.remove') {
    const listingId = String(workflow.input.listingId ?? '')
    if (!listingId) throw new Error('Open a product before removing it from the wishlist.')
    const removed = await removeWishlistItem(userId, listingId)
    if (removed.error) throw new Error(removed.error)
    return { listingId }
  }

  if (workflow.tool === 'shop.update') {
    const shopId = trustedShopId(actor)
    if (!shopId) throw new Error('Create a shop before updating it.')
    const description = String(workflow.input.shopDescription ?? '').trim()
    if (!description) throw new Error('Add a shop description before saving.')
    const updated = await updateShop(shopId, { shop_description: description })
    if (!updated.success || !updated.data?.id) {
      throw new Error(updated.error || 'Could not update the shop.')
    }
    return { shopId, shopDescription: updated.data.shop_description }
  }

  if (workflow.tool === 'inventory.update') {
    const shopId = trustedShopId(actor)
    if (!shopId) throw new Error('Create a shop before updating inventory.')
    const listingId = String(workflow.input.listingId ?? '')
    const quantity = Number(workflow.input.quantity)
    if (!listingId) throw new Error('Open a product before updating stock.')
    if (!Number.isFinite(quantity) || quantity < 0) throw new Error('Enter a valid stock quantity.')
    await ownedListing(listingId, shopId)
    const updated = await updateListing(listingId, { quantity }, userId)
    if (!updated.success) throw new Error(updated.error || 'Could not update stock.')
    return { listingId, shopId, quantity }
  }

  if (workflow.tool === 'price.update') {
    const shopId = trustedShopId(actor)
    if (!shopId) throw new Error('Create a shop before updating a price.')
    const listingId = String(workflow.input.listingId ?? '')
    const price = Number(workflow.input.price)
    if (!listingId) throw new Error('Open a product before updating its price.')
    if (!Number.isFinite(price) || price < 0) throw new Error('Enter a valid price.')
    await ownedListing(listingId, shopId)
    const updated = await updateListing(listingId, { price }, userId)
    if (!updated.success) throw new Error(updated.error || 'Could not update the price.')
    return { listingId, shopId, price }
  }

  if (workflow.tool === 'profile.update') {
    const headline = String(workflow.input.headline ?? '').trim()
    const bio = String(workflow.input.bio ?? '').trim()
    if (!headline && !bio) throw new Error('Add a headline or bio before saving.')
    const updated = await updateProfile(userId, {
      ...(headline ? { headline } : {}),
      ...(bio ? { bio } : {}),
    })
    if (!updated.success) throw new Error(updated.error || 'Could not update the profile.')
    return { headline: updated.data?.headline ?? headline, bio: updated.data?.bio ?? bio }
  }

  if (workflow.tool === 'support.ticket.create') {
    const subject = String(workflow.input.subject ?? 'SHERPA support request').slice(0, 120)
    const description = String(workflow.input.message ?? workflow.input.description ?? '').trim()
    const product = (String(workflow.input.product ?? 'commerce') || 'commerce') as Exclude<
      HelpProduct,
      ''
    >
    const ticket = await createSupportTicket({
      userId,
      subject,
      description: description || subject,
      product: product === ('' as never) ? 'commerce' : product,
    })
    if (ticket.error || !ticket.ticketId) throw new Error(ticket.error || 'Could not open the ticket.')
    return { ticketId: ticket.ticketId }
  }

  throw new Error('That action is not available in SHERPA yet.')
}

async function verifyWrite(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
  result: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = trustedUserId(actor)
  if (!userId) return { ok: false, error: 'Sign in to continue with this action.' }
  if (isSherpaDomainWrite(workflow.tool)) {
    return verifySherpaDomainWrite(workflow, actor, result)
  }

  if (workflow.tool === 'shop.create') {
    const shopId = String(result.shopId ?? '')
    const verified = await verifyShop(shopId, userId)
    return verified.ok ? { ok: true } : verified
  }
  if (workflow.tool === 'product.save_draft') {
    const listingId = String(result.listingId ?? '')
    const shopId = trustedShopId(actor)
    if (!shopId) return { ok: false, error: 'Shop not found.' }
    const verified = await verifyListingDraft(listingId, shopId)
    return verified.ok ? { ok: true } : verified
  }
  if (workflow.tool === 'cart.add') {
    const cartId = String(result.cartId ?? '')
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('cart_items')
      .select('id')
      .eq('cart_id', cartId)
      .eq('listing_id', listingId)
      .limit(1)
    return data?.length ? { ok: true } : { ok: false, error: 'Cart was not updated.' }
  }
  if (workflow.tool === 'cart.update_quantity') {
    const cartId = String(result.cartId ?? '')
    const listingId = String(result.listingId ?? '')
    const quantity = Number(result.quantity)
    const { data } = await supabase
      .from('cart_items')
      .select('id, quantity')
      .eq('cart_id', cartId)
      .eq('listing_id', listingId)
      .maybeSingle()
    if (quantity <= 0) {
      return data ? { ok: false, error: 'Cart item was not removed.' } : { ok: true }
    }
    return data?.quantity === quantity ? { ok: true } : { ok: false, error: 'Cart quantity was not saved.' }
  }
  if (workflow.tool === 'cart.remove') {
    const cartId = String(result.cartId ?? '')
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('cart_items')
      .select('id')
      .eq('cart_id', cartId)
      .eq('listing_id', listingId)
      .maybeSingle()
    return data ? { ok: false, error: 'Cart item was not removed.' } : { ok: true }
  }
  if (workflow.tool === 'wishlist.add') {
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('wishlists')
      .select('id')
      .eq('user_id', userId)
      .eq('listing_id', listingId)
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Wishlist was not updated.' }
  }
  if (workflow.tool === 'wishlist.remove') {
    const listingId = String(result.listingId ?? '')
    const { data } = await supabase
      .from('wishlists')
      .select('id')
      .eq('user_id', userId)
      .eq('listing_id', listingId)
      .maybeSingle()
    return data ? { ok: false, error: 'Wishlist item was not removed.' } : { ok: true }
  }
  if (workflow.tool === 'shop.update') {
    const shopId = trustedShopId(actor)
    if (!shopId) return { ok: false, error: 'Shop not found.' }
    const shop = await getShopById(shopId)
    if (!shop.data || shop.data.user_id !== userId) return { ok: false, error: 'Shop owner did not match.' }
    const expected = String(result.shopDescription ?? workflow.input.shopDescription ?? '')
    return shop.data.shop_description === expected
      ? { ok: true }
      : { ok: false, error: 'Shop description was not saved.' }
  }
  if (workflow.tool === 'inventory.update') {
    const listingId = String(result.listingId ?? '')
    const shopId = trustedShopId(actor)
    if (!shopId) return { ok: false, error: 'Shop not found.' }
    const listing = await ownedListing(listingId, shopId).catch(() => null)
    return listing && Number(listing.quantity) === Number(result.quantity)
      ? { ok: true }
      : { ok: false, error: 'Stock was not saved.' }
  }
  if (workflow.tool === 'price.update') {
    const listingId = String(result.listingId ?? '')
    const shopId = trustedShopId(actor)
    if (!shopId) return { ok: false, error: 'Shop not found.' }
    const listing = await ownedListing(listingId, shopId).catch(() => null)
    return listing && Number(listing.price) === Number(result.price)
      ? { ok: true }
      : { ok: false, error: 'Price was not saved.' }
  }
  if (workflow.tool === 'profile.update') {
    const profile = await getProfile(userId)
    if (!profile.data) return { ok: false, error: 'Profile was not saved.' }
    if (result.headline && profile.data.headline !== result.headline) {
      return { ok: false, error: 'Headline was not saved.' }
    }
    if (result.bio && profile.data.bio !== result.bio) {
      return { ok: false, error: 'Bio was not saved.' }
    }
    return { ok: true }
  }
  if (workflow.tool === 'support.ticket.create') {
    const ticketId = String(result.ticketId ?? '')
    const { data } = await supabase
      .from('support_tickets')
      .select('id, user_id')
      .eq('id', ticketId)
      .maybeSingle()
    return data?.user_id === userId ? { ok: true } : { ok: false, error: 'Ticket was not saved.' }
  }
  return { ok: true }
}

export function actorIsStaff(actor: SherpaActor): boolean {
  return canAccessStaffConsole((actor.role ?? null) as UserRole | null)
}
