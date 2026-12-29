/**
 * Human-readable SHErpa workflow results. Never invent live commerce data.
 */

import { getSherpaTool } from '~/lib/ai/tools'
import type { SherpaWorkflow } from '~/lib/ai/workflows'

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map((row) => asRecord(row)).filter(Boolean) as Record<string, unknown>[] : []
}

function displayText(value: unknown, fallback: string) {
  return String(value || fallback)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

export function formatSherpaResult(workflow: SherpaWorkflow): string {
  if (workflow.state === 'EXPIRED') return workflow.error || 'That confirmation expired. Ask again.'
  if (workflow.state === 'CANCELLED') return 'Cancelled. Nothing was saved.'
  if (workflow.state === 'FAILED') return workflow.error || 'Could not finish that action.'
  if (workflow.state !== 'COMPLETED') return ''

  const result = workflow.result ?? {}
  switch (workflow.tool) {
    case 'capabilities.list': {
      const tools = Array.isArray(result.tools) ? result.tools.map(String) : []
      if (!tools.length) return 'No actions are available yet.'
      const labels = tools
        .map((name) => getSherpaTool(name)?.description)
        .filter((label): label is string => Boolean(label))
      const preview = labels.slice(0, 6).join('; ')
      return labels.length > 6
        ? `I can help with ${labels.length} actions, including ${preview}.`
        : `I can help with: ${preview}.`
    }
    case 'shop.check_name':
      return result.available
        ? `${String(result.name || 'That name')} is available.`
        : `${String(result.name || 'That name')} is already taken.`
    case 'cart.view': {
      const items = asList(result.items)
      if (!items.length) return 'Your cart is empty.'
      return items
        .map((item) => `${String(item.title || 'Item')} × ${String(item.quantity ?? 1)}`)
        .join('\n')
    }
    case 'wishlist.view': {
      const ids = Array.isArray(result.listingIds) ? result.listingIds : []
      return ids.length ? `${ids.length} saved listing${ids.length === 1 ? '' : 's'}.` : 'Your wishlist is empty.'
    }
    case 'coupon.list': {
      const offers = asList(result.offers)
      if (!offers.length) return 'No coupons are available right now.'
      return offers
        .map((offer) => `${String(offer.code)} · ${String(offer.name)}`)
        .join('\n')
    }
    case 'order.lookup':
    case 'order.track': {
      const orders = asList(result.orders)
      if (!orders.length) return 'No orders were found for this account.'
      return orders
        .map((order) => {
          const tracking = order.tracking_numbers ? ` · ${String(order.tracking_numbers)}` : ''
          return `${String(order.order_number)} · ${String(order.order_status || 'status unknown')}${tracking}`
        })
        .join('\n')
    }
    case 'inventory.view':
      return `${String(result.title || 'Listing')} has ${String(result.quantity ?? 0)} in stock.`
    case 'profile.view':
      return [result.full_name, result.headline, result.bio].filter(Boolean).map(String).join('\n') || 'Profile loaded.'
    case 'shop.health':
      return 'Shop dashboard loaded from your live seller data.'
    case 'search.listings': {
      const ids = Array.isArray(result.listingIds) ? result.listingIds : []
      return ids.length ? `Found ${ids.length} matching listing${ids.length === 1 ? '' : 's'}.` : 'No matching listings.'
    }
    case 'shop.create':
      return result.shopName ? `Saved shop ${String(result.shopName)}.` : 'Shop saved and checked.'
    case 'shop.update':
      return 'Shop description saved and checked.'
    case 'product.save_draft':
      return result.title ? `Draft saved for ${String(result.title)}.` : 'Listing draft saved and checked.'
    case 'cart.add':
      return 'Added to your cart and checked.'
    case 'cart.update_quantity':
      return `Cart quantity is now ${String(result.quantity ?? '')}.`.trim()
    case 'cart.remove':
      return 'Removed from your cart and checked.'
    case 'wishlist.add':
      return 'Saved to your wishlist and checked.'
    case 'wishlist.remove':
      return 'Removed from your wishlist and checked.'
    case 'inventory.update':
      return `Stock is now ${String(result.quantity ?? '')}.`.trim()
    case 'price.update':
      return `Price is now ${String(result.price ?? '')}.`.trim()
    case 'profile.update':
      return 'Profile saved and checked.'
    case 'support.ticket.create':
      return 'Support ticket opened and checked.'
    case 'feed.list':
    case 'post.search': {
      const posts = asList(result.posts)
      if (!posts.length) return 'No posts were found.'
      return posts.map((post) => String(post.content || 'Post')).join('\n')
    }
    case 'job.search': {
      const jobs = asList(result.jobs)
      if (!jobs.length) return 'No jobs were found.'
      return jobs.map((job) => `${String(job.title)} · ${String(job.company_name || '')}`.trim()).join('\n')
    }
    case 'event.list': {
      const events = asList(result.events)
      if (!events.length) return 'No upcoming events were found.'
      return events.map((event) => `${String(event.title)} · ${String(event.start_time || '')}`.trim()).join('\n')
    }
    case 'group.list': {
      const groups = asList(result.groups)
      if (!groups.length) return 'No groups were found.'
      return groups.map((group) => displayText(group.title, 'Group')).join('\n')
    }
    case 'course.search':
    case 'course.enrolled': {
      const programs = asList(result.programs)
      if (!programs.length) return 'No classes were found.'
      return programs.map((program) => String(program.title || 'Class')).join('\n')
    }
    case 'meeting.list': {
      const meetings = asList(result.meetings)
      if (!meetings.length) return 'No meetings were found.'
      return meetings.map((meeting) => String(meeting.title || 'Meeting')).join('\n')
    }
    case 'chat.list': {
      const chats = asList(result.chats)
      if (!chats.length) return 'No conversations were found.'
      return chats.map((chat) => String(chat.name || 'Chat')).join('\n')
    }
    case 'chat.messages': {
      const messages = asList(result.messages)
      if (!messages.length) return 'No messages were found in this conversation.'
      return messages.map((message) => String(message.content || '')).filter(Boolean).join('\n')
    }
    case 'post.comment':
      return 'Comment saved and checked.'
    case 'post.react':
      return 'Reaction saved and checked.'
    case 'post.save_draft':
      return 'Post draft saved on this device.'
    case 'job.save':
      return 'Job saved and checked.'
    case 'job.apply':
      return 'Application saved and checked.'
    case 'job.create':
      return result.title ? `Job posted: ${String(result.title)}.` : 'Job saved and checked.'
    case 'event.register':
      return 'Event registration saved and checked.'
    case 'event.create':
      return result.title ? `Event created: ${String(result.title)}.` : 'Event saved and checked.'
    case 'group.join':
      return result.pending ? 'Join request sent and checked.' : 'Joined the group and checked.'
    case 'group.create':
      return result.title ? `Group created: ${String(result.title)}.` : 'Group saved and checked.'
    case 'profile.follow':
      return 'Follow saved and checked.'
    case 'shop.follow':
      return 'Shop follow saved and checked.'
    case 'course.enroll':
      return 'Enrollment saved and checked.'
    case 'meeting.create':
      return result.title ? `Meeting created: ${String(result.title)}.` : 'Meeting saved and checked.'
    case 'meeting.cancel':
      return 'Meeting cancelled and checked.'
    case 'chat.message.send':
      return 'Message sent and checked.'
    case 'notification.list': {
      const notifications = asList(result.notifications)
      if (!notifications.length) return 'No notifications were found.'
      return notifications
        .map((row) => `${String(row.title || 'Notification')}${row.message ? ` · ${String(row.message)}` : ''}`)
        .join('\n')
    }
    case 'help.search': {
      const articles = asList(result.articles)
      if (!articles.length) return 'No help articles were found.'
      return articles.map((article) => String(article.title || 'Help article')).join('\n')
    }
    default:
      return 'Saved and checked.'
  }
}
