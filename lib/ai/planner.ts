/**
 * Detect confirmation-gated SHErpa actions from the current user turn.
 */

import type { SherpaToolName } from '~/lib/ai/tools'

export type SherpaPlannedAction = {
  tool: SherpaToolName
  write: boolean
  shopName?: string
  listingTitle?: string
  listingId?: string
  query?: string
  quantity?: number
  price?: number
  shopDescription?: string
  headline?: string
  bio?: string
  postId?: string
  jobId?: string
  eventId?: string
  groupId?: string
  programId?: string
  programSlug?: string
  profileId?: string
  profileHandle?: string
  shopSlug?: string
  chatId?: string
  meetingId?: string
  comment?: string
  title?: string
  body?: string
  startAt?: string
  companyName?: string
  location?: string
}

const UUID_RE =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i

function quotedName(message: string): string | undefined {
  const match = message.match(/["“](.+?)["”]/)
  const value = match?.[1]?.trim()
  return value && value.length >= 2 ? value.slice(0, 200) : undefined
}

function namedShop(message: string): string | undefined {
  const quoted = quotedName(message)
  if (quoted) return quoted
  const match = message.match(
    /\b(?:shop|store)(?:\s+called|\s+named)?\s+([A-Z0-9][\w'& -]{1,80})/i,
  )
  const value = match?.[1]?.trim()
  if (!value) return undefined
  if (/^(for|with|that|and|please)$/i.test(value)) return undefined
  return value.replace(/[.?!,]+$/, '').slice(0, 200)
}

function parsePositiveInt(message: string, labels: string[]): number | undefined {
  const label = labels.join('|')
  const labeled = message.match(new RegExp(`\\b(?:${label})\\s*(?:to|=|:)?\\s*(\\d{1,4})\\b`, 'i'))
  if (labeled?.[1]) return Number(labeled[1])
  const trailing = message.match(new RegExp(`\\b(\\d{1,4})\\s*(?:${label})\\b`, 'i'))
  if (trailing?.[1]) return Number(trailing[1])
  return undefined
}

function parsePrice(message: string): number | undefined {
  const match = message.match(
    /\b(?:price|mrp|cost)\s*(?:to|=|:)?\s*(?:rs\.?|inr|₹)?\s*(\d+(?:\.\d{1,2})?)/i,
  )
  if (!match?.[1]) return undefined
  const value = Number(match[1])
  return Number.isFinite(value) && value >= 0 ? value : undefined
}

function afterCue(message: string, cue: RegExp): string | undefined {
  const match = message.match(cue)
  const value = match?.[1]?.trim().replace(/[.!?]+$/, '')
  return value && value.length >= 2 ? value.slice(0, 2000) : undefined
}

function ctxString(context: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = context?.[key]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function planSherpaAction(
  message: string,
  context?: {
    listing_id?: unknown
    listing_title?: unknown
    post_id?: unknown
    job_id?: unknown
    event_id?: unknown
    group_id?: unknown
    program_id?: unknown
    program_slug?: unknown
    profile_handle?: unknown
    shop_slug?: unknown
    chat_id?: unknown
    meeting_id?: unknown
    [key: string]: unknown
  },
): SherpaPlannedAction | null {
  const lower = message.toLowerCase()
  const listingId =
    (typeof context?.listing_id === 'string' && context.listing_id) ||
    message.match(UUID_RE)?.[0] ||
    undefined
  const postId = ctxString(context, 'post_id')
  const jobId = ctxString(context, 'job_id')
  const eventId = ctxString(context, 'event_id')
  const groupId = ctxString(context, 'group_id')
  const programSlug = ctxString(context, 'program_slug')
  const programId = ctxString(context, 'program_id')
  const profileHandle = ctxString(context, 'profile_handle')
  const shopSlug = ctxString(context, 'shop_slug')
  const chatId = ctxString(context, 'chat_id')
  const meetingId = ctxString(context, 'meeting_id')

  if (
    /\b(what can you (?:do|help)|list (?:your )?capabilities|what can sherpa)\b/.test(lower)
  ) {
    return { tool: 'capabilities.list', write: false }
  }
  if (/\b(create|open|start|build)\b.{0,40}\b(shop|store|storefront)\b/.test(lower)) {
    return { tool: 'shop.create', write: true, shopName: namedShop(message) }
  }
  if (/\b(check|available|availability)\b.{0,30}\bshop name\b/.test(lower) || /\bis .+ available\b/.test(lower)) {
    return { tool: 'shop.check_name', write: false, shopName: namedShop(message) ?? quotedName(message) }
  }
  if (
    /\b(update|change|edit|set)\b.{0,40}\bshop description\b/.test(lower) ||
    /\bshop description\b.{0,20}\b(to|:)/.test(lower)
  ) {
    return {
      tool: 'shop.update',
      write: true,
      shopDescription:
        quotedName(message) ||
        afterCue(message, /\bshop description\b(?:\s+(?:to|:))?\s+(.+)$/i),
    }
  }
  if (
    /\b(save|create|add)\b.{0,40}\b(listing|product) draft\b/.test(lower) ||
    /\blist (?:this|a|my) product\b/.test(lower) ||
    /\bsave (?:this|the) listing\b/.test(lower)
  ) {
    return {
      tool: 'product.save_draft',
      write: true,
      listingTitle:
        quotedName(message) ||
        (typeof context?.listing_title === 'string' ? context.listing_title : undefined),
    }
  }
  if (/\b(set|update|change)\b.{0,20}\b(price|mrp)\b/.test(lower) || /\bprice\b.{0,12}\bto\b/.test(lower)) {
    return { tool: 'price.update', write: true, listingId, price: parsePrice(message) }
  }
  if (
    /\b(set|update|change)\b.{0,24}\b(stock|inventory|quantity)\b/.test(lower) &&
    /\b(listing|product|stock|inventory)\b/.test(lower) &&
    !/\bcart\b/.test(lower)
  ) {
    return {
      tool: 'inventory.update',
      write: true,
      listingId,
      quantity: parsePositiveInt(message, ['stock', 'inventory', 'quantity', 'qty', 'units?']),
    }
  }
  if (/\b(stock|inventory|how many (?:left|in stock)|low stock)\b/.test(lower) && listingId) {
    return { tool: 'inventory.view', write: false, listingId }
  }
  if (/\b(remove|delete|take)\b.{0,24}\b(from )?(the )?(cart|bag)\b/.test(lower)) {
    return { tool: 'cart.remove', write: true, listingId }
  }
  if (
    /\b(set|update|change)\b.{0,24}\b(quantity|qty)\b/.test(lower) &&
    /\b(cart|bag)\b/.test(lower)
  ) {
    return {
      tool: 'cart.update_quantity',
      write: true,
      listingId,
      quantity: parsePositiveInt(message, ['quantity', 'qty']),
    }
  }
  if (/\b(add|put)\b.{0,20}\b(cart|bag)\b/.test(lower) && listingId) {
    return { tool: 'cart.add', write: true, listingId }
  }
  if (/\b(what(?:'s| is) in my cart|show (?:my )?cart|view (?:my )?cart|cart contents)\b/.test(lower)) {
    return { tool: 'cart.view', write: false }
  }
  if (/\b(remove|delete)\b.{0,24}\b(from )?(the )?(wishlist|favourites?|favorites?)\b/.test(lower)) {
    return { tool: 'wishlist.remove', write: true, listingId }
  }
  if (/\b(wishlist|favourite|favorite|save for later)\b/.test(lower) && listingId) {
    return { tool: 'wishlist.add', write: true, listingId }
  }
  if (/\b(my wishlist|show (?:my )?wishlist|view (?:my )?wishlist|saved items)\b/.test(lower)) {
    return { tool: 'wishlist.view', write: false }
  }
  if (/\b(coupons?|available offers?|discount codes?)\b/.test(lower)) {
    return { tool: 'coupon.list', write: false }
  }
  if (/\b(support ticket|open a ticket|file a ticket)\b/.test(lower)) {
    return { tool: 'support.ticket.create', write: true }
  }
  if (/\b(track(?:ing)?|shipment|where is my (?:order|package)|delivery status)\b/.test(lower)) {
    return { tool: 'order.track', write: false }
  }
  if (/\b(where is my order|my orders|order status)\b/.test(lower)) {
    return { tool: 'order.lookup', write: false }
  }
  if (/\b(shop health|how is my shop|shop dashboard)\b/.test(lower)) {
    return { tool: 'shop.health', write: false }
  }
  if (/\b(update|change|set)\b.{0,20}\b(bio|headline)\b/.test(lower)) {
    const headline = /\bheadline\b/.test(lower)
      ? quotedName(message) || afterCue(message, /\bheadline\b(?:\s+(?:to|:))?\s+(.+)$/i)
      : undefined
    const bio = /\bbio\b/.test(lower)
      ? quotedName(message) || afterCue(message, /\bbio\b(?:\s+(?:to|:))?\s+(.+)$/i)
      : undefined
    return { tool: 'profile.update', write: true, headline, bio }
  }
  if (/\b(my profile|show (?:my )?profile|view (?:my )?profile)\b/.test(lower)) {
    return { tool: 'profile.view', write: false }
  }
  if (/\b(community feed|show (?:the )?feed|latest posts)\b/.test(lower)) {
    return { tool: 'feed.list', write: false }
  }
  if (/\b(search|find)\b.{0,20}\bposts?\b/.test(lower)) {
    return { tool: 'post.search', write: false, query: message }
  }
  if (/\b(comment|reply)\b/.test(lower) && (postId || /\bpost\b/.test(lower))) {
    return {
      tool: 'post.comment',
      write: true,
      postId,
      comment: quotedName(message) || afterCue(message, /\b(?:comment|reply)(?:\s+(?:with|:))?\s+(.+)$/i),
    }
  }
  if (/\b(like|react|celebrate|love)\b.{0,20}\b(post|this)\b/.test(lower) || (/\blike this\b/.test(lower) && postId)) {
    return { tool: 'post.react', write: true, postId }
  }
  if (/\b(save|keep)\b.{0,20}\b(post|draft)\b/.test(lower) && /\b(post|community)\b/.test(lower)) {
    return {
      tool: 'post.save_draft',
      write: true,
      body: quotedName(message) || afterCue(message, /\b(?:post|draft)\b(?:\s+(?:about|:))?\s+(.+)$/i) || message,
    }
  }
  if (/\b(find|search|show|list)\b.{0,24}\bjobs?\b/.test(lower) || /\bjob openings?\b/.test(lower)) {
    return { tool: 'job.search', write: false, query: message }
  }
  if (/\b(save|bookmark)\b.{0,16}\bjob\b/.test(lower)) {
    return { tool: 'job.save', write: true, jobId }
  }
  if (/\bapply\b.{0,16}\b(job|role|position)\b/.test(lower) || /\bapply to this job\b/.test(lower)) {
    return { tool: 'job.apply', write: true, jobId, comment: quotedName(message) }
  }
  if (/\b(post|create|publish)\b.{0,20}\bjob\b/.test(lower)) {
    return {
      tool: 'job.create',
      write: true,
      title: quotedName(message) || afterCue(message, /\bjob(?:\s+(?:called|named|for))?\s+(.+)$/i),
      body: afterCue(message, /\b(?:description|about)\b(?:\s+(?:to|:))?\s+(.+)$/i),
      companyName: afterCue(message, /\b(?:company|at)\b(?:\s+(?:called|:))?\s+([A-Z0-9][\w'&. -]{1,80})/i),
      location: afterCue(message, /\b(?:in|location)\b\s+([A-Za-z][\w ,.-]{1,80})/i),
    }
  }
  if (/\b(upcoming events?|show (?:the )?events?|list events?|find events?)\b/.test(lower)) {
    return { tool: 'event.list', write: false }
  }
  if (/\b(register|rsvp|sign up)\b.{0,20}\bevent\b/.test(lower) || /\brsvp\b/.test(lower)) {
    return { tool: 'event.register', write: true, eventId }
  }
  if (/\b(create|host|schedule)\b.{0,20}\bevent\b/.test(lower)) {
    return {
      tool: 'event.create',
      write: true,
      title: quotedName(message) || afterCue(message, /\bevent(?:\s+(?:called|named))?\s+(.+)$/i),
      startAt: afterCue(message, /\b(?:on|at|starting)\b\s+(.+)$/i),
    }
  }
  if (/\b(list|show|find|search)\b.{0,20}\bgroups?\b/.test(lower)) {
    return { tool: 'group.list', write: false, query: message }
  }
  if (/\bjoin\b.{0,16}\bgroup\b/.test(lower)) {
    return { tool: 'group.join', write: true, groupId }
  }
  if (/\b(create|start)\b.{0,16}\bgroup\b/.test(lower)) {
    return {
      tool: 'group.create',
      write: true,
      title: quotedName(message) || afterCue(message, /\bgroup(?:\s+(?:called|named))?\s+(.+)$/i),
    }
  }
  if (/\bfollow\b.{0,16}\b(this )?(shop|store)\b/.test(lower) || (/\bfollow\b/.test(lower) && shopSlug)) {
    return { tool: 'shop.follow', write: true, shopSlug }
  }
  if (/\bfollow\b.{0,20}\b(this )?(person|member|profile|them|her|him)\b/.test(lower) || (/\bfollow\b/.test(lower) && profileHandle)) {
    return { tool: 'profile.follow', write: true, profileHandle }
  }
  if (/\b(find|search|show|list)\b.{0,24}\b(class(?:es)?|courses?|programs?)\b/.test(lower)) {
    return { tool: 'course.search', write: false, query: message }
  }
  if (/\b(my (?:classes|courses|enrollments)|enrolled classes)\b/.test(lower)) {
    return { tool: 'course.enrolled', write: false }
  }
  if (/\benroll\b/.test(lower) && /\b(class|course|program)\b/.test(lower)) {
    return { tool: 'course.enroll', write: true, programId, programSlug }
  }
  if (/\b(my meetings|upcoming meetings|list meetings)\b/.test(lower)) {
    return { tool: 'meeting.list', write: false }
  }
  if (/\bcancel\b.{0,16}\bmeeting\b/.test(lower)) {
    return { tool: 'meeting.cancel', write: true, meetingId }
  }
  if (/\b(create|schedule|book)\b.{0,20}\bmeeting\b/.test(lower)) {
    return {
      tool: 'meeting.create',
      write: true,
      title: quotedName(message) || afterCue(message, /\bmeeting(?:\s+(?:called|named|about))?\s+(.+)$/i),
      body: message,
    }
  }
  if (/\b(my chats|my conversations|list chats|show (?:my )?messages)\b/.test(lower) && !chatId) {
    return { tool: 'chat.list', write: false }
  }
  if (/\b(read|show|open)\b.{0,16}\b(messages|chat|conversation)\b/.test(lower) || (chatId && /\bmessages?\b/.test(lower))) {
    return { tool: 'chat.messages', write: false, chatId }
  }
  if (/\b(send|reply)\b.{0,20}\b(message|chat)\b/.test(lower) || (chatId && /\bsend\b/.test(lower))) {
    return {
      tool: 'chat.message.send',
      write: true,
      chatId,
      comment: quotedName(message) || afterCue(message, /\b(?:send|say|reply)(?:\s+(?:that|:))?\s+(.+)$/i),
    }
  }
  if (/\b(my notifications|show (?:my )?notifications|unread (?:alerts|notifications))\b/.test(lower)) {
    return { tool: 'notification.list', write: false }
  }
  if (/\b(help articles?|search help|customer support faq|seller support faq)\b/.test(lower)) {
    return { tool: 'help.search', write: false, query: message }
  }
  if (/\b(find|search|show me)\b/.test(lower) && /\b(product|listing|necklace|saree|shop)\b/.test(lower)) {
    return { tool: 'search.listings', write: false, query: message }
  }
  return null
}

export function isWriteAssistAction(type: string): boolean {
  return ['add_to_cart', 'checkout', 'follow_shop', 'message_seller'].includes(type)
}

export function missingSherpaInput(planned: SherpaPlannedAction): string | null {
  if (
    ['cart.add', 'cart.remove', 'cart.update_quantity', 'wishlist.add', 'wishlist.remove', 'inventory.view', 'inventory.update', 'price.update'].includes(
      planned.tool,
    ) &&
    !planned.listingId
  ) {
    return 'Open a product first so SHERPA knows which listing to use.'
  }
  if ((planned.tool === 'cart.update_quantity' || planned.tool === 'inventory.update') && planned.quantity == null) {
    return 'Say the quantity to use, for example “set quantity to 2”.'
  }
  if (planned.tool === 'price.update' && planned.price == null) {
    return 'Say the price to use, for example “set price to 499”.'
  }
  if (planned.tool === 'shop.update' && !planned.shopDescription?.trim()) {
    return 'Tell SHERPA the new shop description.'
  }
  if (planned.tool === 'profile.update' && !planned.headline?.trim() && !planned.bio?.trim()) {
    return 'Tell SHERPA the new headline or bio.'
  }
  if (planned.tool === 'post.comment' && !planned.postId) return 'Open a post first so SHERPA knows where to comment.'
  if (planned.tool === 'post.comment' && !planned.comment?.trim()) return 'Tell SHERPA the comment to post.'
  if (planned.tool === 'post.react' && !planned.postId) return 'Open a post first so SHERPA knows which post to react to.'
  if (planned.tool === 'post.save_draft' && !planned.body?.trim()) return 'Tell SHERPA the post draft to save.'
  if ((planned.tool === 'job.save' || planned.tool === 'job.apply') && !planned.jobId) {
    return 'Open a job first so SHERPA knows which role to use.'
  }
  if (planned.tool === 'job.create' && (!planned.title?.trim() || !planned.companyName?.trim() || !planned.location?.trim())) {
    return 'Tell SHERPA the job title, company, and location.'
  }
  if (planned.tool === 'event.register' && !planned.eventId) return 'Open an event first so SHERPA knows which event to join.'
  if (planned.tool === 'event.create' && (!planned.title?.trim() || !planned.startAt?.trim())) {
    return 'Tell SHERPA the event title and start time.'
  }
  if (planned.tool === 'group.join' && !planned.groupId) return 'Open a group first so SHERPA knows which group to join.'
  if (planned.tool === 'group.create' && !planned.title?.trim()) return 'Tell SHERPA the group name.'
  if (planned.tool === 'profile.follow' && !planned.profileHandle && !planned.profileId) {
    return 'Open a member profile first so SHERPA knows who to follow.'
  }
  if (planned.tool === 'shop.follow' && !planned.shopSlug) return 'Open a shop first so SHERPA knows which shop to follow.'
  if (planned.tool === 'course.enroll' && !planned.programId && !planned.programSlug) {
    return 'Open a class first so SHERPA knows which course to enroll in.'
  }
  if (planned.tool === 'meeting.cancel' && !planned.meetingId) return 'Open a meeting first so SHERPA knows which meeting to cancel.'
  if (planned.tool === 'meeting.create' && !planned.title?.trim() && !planned.body?.trim()) {
    return 'Tell SHERPA the meeting title.'
  }
  if ((planned.tool === 'chat.messages' || planned.tool === 'chat.message.send') && !planned.chatId) {
    return 'Open a conversation first so SHERPA knows which chat to use.'
  }
  if (planned.tool === 'chat.message.send' && !planned.comment?.trim()) return 'Tell SHERPA the message to send.'
  return null
}
