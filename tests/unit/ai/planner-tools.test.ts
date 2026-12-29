import { beforeEach, describe, expect, it } from 'vitest'

import { formatSherpaResult } from '~/lib/ai/results'
import { missingSherpaInput, planSherpaAction } from '~/lib/ai/planner'
import { listSherpaCapabilities, SHERPA_TOOLS } from '~/lib/ai/tools'
import {
  createSherpaWorkflow,
  expireStaleSherpaWorkflows,
  requestSherpaApproval,
  resetSherpaWorkflowStore,
} from '~/lib/ai/workflows'

const LISTING = '11111111-1111-4111-8111-111111111111'

describe('SHERPA planner tools', () => {
  it('plans cart, wishlist, tracking, coupons, and capabilities from real phrases', () => {
    expect(planSherpaAction('what can you do')).toMatchObject({ tool: 'capabilities.list' })
    expect(planSherpaAction('show my cart')).toMatchObject({ tool: 'cart.view', write: false })
    expect(planSherpaAction('remove this from the cart', { listing_id: LISTING })).toMatchObject({
      tool: 'cart.remove',
      listingId: LISTING,
      write: true,
    })
    expect(planSherpaAction('set cart quantity to 3', { listing_id: LISTING })).toMatchObject({
      tool: 'cart.update_quantity',
      quantity: 3,
    })
    expect(planSherpaAction('show my wishlist')).toMatchObject({ tool: 'wishlist.view' })
    expect(planSherpaAction('remove from wishlist', { listing_id: LISTING })).toMatchObject({
      tool: 'wishlist.remove',
    })
    expect(planSherpaAction('track my shipment')).toMatchObject({ tool: 'order.track' })
    expect(planSherpaAction('show available coupons')).toMatchObject({ tool: 'coupon.list' })
    expect(planSherpaAction('set price to 499', { listing_id: LISTING })).toMatchObject({
      tool: 'price.update',
      price: 499,
    })
    expect(planSherpaAction('update shop description to "Handmade jewellery from Jaipur"')).toMatchObject({
      tool: 'shop.update',
      shopDescription: 'Handmade jewellery from Jaipur',
    })
    expect(planSherpaAction('find jobs')).toMatchObject({ tool: 'job.search', write: false })
    expect(planSherpaAction('upcoming events')).toMatchObject({ tool: 'event.list', write: false })
    expect(planSherpaAction('show classes')).toMatchObject({ tool: 'course.search', write: false })
    expect(planSherpaAction('my meetings')).toMatchObject({ tool: 'meeting.list', write: false })
    expect(planSherpaAction('show the feed')).toMatchObject({ tool: 'feed.list', write: false })
    expect(planSherpaAction('list groups')).toMatchObject({ tool: 'group.list', write: false })
    expect(planSherpaAction('my chats')).toMatchObject({ tool: 'chat.list', write: false })
    expect(planSherpaAction('show my notifications')).toMatchObject({ tool: 'notification.list' })
    expect(planSherpaAction('help articles')).toMatchObject({ tool: 'help.search' })
  })

  it('asks for missing listing or quantity instead of guessing', () => {
    const planned = planSherpaAction('remove this from the cart')
    expect(planned).toMatchObject({ tool: 'cart.remove' })
    expect(missingSherpaInput(planned!)).toMatch(/Open a product/)
    expect(
      missingSherpaInput({ tool: 'cart.update_quantity', write: true, listingId: LISTING }),
    ).toMatch(/quantity/)
    expect(missingSherpaInput({ tool: 'job.apply', write: true })).toMatch(/Open a job/)
    expect(missingSherpaInput({ tool: 'chat.message.send', write: true, chatId: 'chat-1' })).toMatch(
      /message/,
    )
  })

  it('lists capabilities without blocked payment tools', () => {
    const names = listSherpaCapabilities({ authenticated: true, seller: true }).map((tool) => tool.name)
    expect(names).toContain('cart.view')
    expect(names).toContain('shop.update')
    expect(names).toContain('job.search')
    expect(names).toContain('chat.message.send')
    expect(names).not.toContain('payment.charge')
    expect(names).not.toContain('message.send')
    expect(SHERPA_TOOLS['listing.publish' as never]).toBeUndefined()
  })
})

describe('SHERPA result copy and expiry', () => {
  beforeEach(() => {
    resetSherpaWorkflowStore()
  })

  it('formats live cart and order results without inventing rows', () => {
    const cart = createSherpaWorkflow({ userId: 'user-1', tool: 'cart.view' })
    cart.state = 'COMPLETED'
    cart.result = { items: [{ title: 'Meera Bracelet', quantity: 2 }] }
    expect(formatSherpaResult(cart)).toContain('Meera Bracelet × 2')

    const caps = createSherpaWorkflow({ userId: 'user-1', tool: 'capabilities.list' })
    caps.state = 'COMPLETED'
    caps.result = { tools: ['cart.view', 'cart.add', 'wishlist.view', 'order.track', 'shop.create', 'shop.update', 'profile.view', 'coupon.list', 'search.listings'] }
    expect(formatSherpaResult(caps)).toContain('9 actions')
    expect(formatSherpaResult(caps)).not.toContain('cart.view')
    expect(formatSherpaResult(caps)).toMatch(/cart|order|shop/i)

    const empty = createSherpaWorkflow({ userId: 'user-1', tool: 'order.track' })
    empty.state = 'COMPLETED'
    empty.result = { orders: [] }
    expect(formatSherpaResult(empty)).toMatch(/No orders/)

    const jobs = createSherpaWorkflow({ userId: 'user-1', tool: 'job.search' })
    jobs.state = 'COMPLETED'
    jobs.result = { jobs: [{ title: 'Designer', company_name: 'Meera Studio' }] }
    expect(formatSherpaResult(jobs)).toContain('Designer · Meera Studio')
  })

  it('expires a waiting approval after the TTL', () => {
    const workflow = createSherpaWorkflow({
      userId: 'user-1',
      tool: 'shop.create',
    })
    const approval = requestSherpaApproval(workflow.id, 'user-1')
    const expired = expireStaleSherpaWorkflows('user-1', approval.expiresAt + 1)
    expect(expired[0]?.state).toBe('EXPIRED')
  })
})
