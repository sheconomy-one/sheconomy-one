/**
 * Community, class, chat, and co-work SHErpa tools on existing APIs.
 */

import { fetchProgramBySlug, fetchEnrolledPrograms, fetchPublishedProgramsPage } from '~/class/lib/programs'
import { searchPrograms } from '~/class/lib/program-search'
import { enrollInCourse } from '~/class/lib/enrollment'
import {
  fetchConversationParticipants,
  fetchMessages,
  fetchUserChats,
  sendMessage,
} from '~/chat/lib/chats'
import { followShop } from '~/commerce/lib/shop-follows'
import { fetchCommunityFeedPage, searchPosts } from '~/community/lib/community'
import { saveComposeDraft } from '~/community/lib/compose-draft'
import { fetchNotifications } from '~/community/lib/notifications'
import { fetchUpcomingEvents, registerForEvent, createEvent } from '~/community/lib/events'
import { fetchGroup, fetchGroups, joinGroup, createGroup } from '~/community/lib/groups'
import { applyToJob, createJob, saveJob, searchJobs } from '~/community/lib/jobs'
import { addPostComment, setPostReaction } from '~/community/lib/post-engagement'
import { followProfile } from '~/community/lib/profile-follows'
import {
  cancelMeeting,
  createMeeting,
  fetchMeetingByCode,
  fetchMeetingById,
  fetchMyMeetings,
} from '~/co-work/lib/meetings'
import { draftMeetingWithAi } from '~/lib/ai/client'
import { trustedUserId, type SherpaActor } from '~/lib/ai/policy'
import type { SherpaWorkflow } from '~/lib/ai/workflows'
import { fetchHelpArticles } from '~/lib/help/support'
import { formatSecurityAlertMessage } from '~/lib/notifications/security-alert-copy'
import { getShopBySlug } from '~/lib/shop/shop.service'
import { supabase } from '~/lib/supabase'

const DOMAIN_READS = new Set([
  'feed.list',
  'post.search',
  'job.search',
  'event.list',
  'group.list',
  'course.search',
  'course.enrolled',
  'meeting.list',
  'chat.list',
  'chat.messages',
  'notification.list',
  'help.search',
])

const DOMAIN_WRITES = new Set([
  'post.save_draft',
  'post.comment',
  'post.react',
  'job.save',
  'job.apply',
  'job.create',
  'event.register',
  'event.create',
  'group.join',
  'group.create',
  'profile.follow',
  'shop.follow',
  'course.enroll',
  'meeting.create',
  'meeting.cancel',
  'chat.message.send',
])

export function isSherpaDomainRead(tool: string) {
  return DOMAIN_READS.has(tool)
}

export function isSherpaDomainWrite(tool: string) {
  return DOMAIN_WRITES.has(tool)
}

async function requireParticipant(conversationId: string, userId: string) {
  const participants = await fetchConversationParticipants(conversationId)
  if (!participants[userId]) throw new Error('That conversation is not available on this account.')
}

async function resolveProfileId(handleOrId: string) {
  if (/^[0-9a-f-]{36}$/i.test(handleOrId)) return handleOrId
  const { data } = await supabase.from('profiles').select('id').eq('username', handleOrId).maybeSingle()
  if (!data?.id) throw new Error('That member profile was not found.')
  return data.id
}

async function resolveProgramId(programId?: string, programSlug?: string) {
  if (programId) return programId
  if (!programSlug) throw new Error('Open a class first so SHERPA knows which course to use.')
  const found = await fetchProgramBySlug(programSlug)
  if (!found.program?.id) throw new Error(found.error || 'That class was not found.')
  return found.program.id
}

function topicQuery(raw: string, extras: string[]) {
  let query = raw.toLowerCase()
  query = query.replace(
    /\b(find|search|show|list|me|the|my|upcoming|open|latest|please|about|for|a|an)\b/g,
    ' ',
  )
  for (const word of extras) {
    query = query.replace(new RegExp(`\\b${word}\\b`, 'g'), ' ')
  }
  return query.replace(/\s+/g, ' ').trim()
}

function postPreview(content: string | null | undefined) {
  return (content ?? '').trim().slice(0, 180)
}

async function resolveMeetingId(meetingId: string) {
  if (/^[0-9a-f-]{36}$/i.test(meetingId)) {
    const meeting = await fetchMeetingById(meetingId)
    if (!meeting) throw new Error('That meeting was not found.')
    return meeting.id
  }
  const meeting = await fetchMeetingByCode(meetingId)
  if (!meeting) throw new Error('That meeting was not found.')
  return meeting.id
}

export async function executeSherpaDomainRead(workflow: SherpaWorkflow, actor: SherpaActor) {
  const userId = trustedUserId(actor)
  switch (workflow.tool) {
    case 'feed.list': {
      const feed = await fetchCommunityFeedPage(0, 5)
      return {
        posts: feed.items.map((post) => ({
          id: post.id,
          content: postPreview(post.content),
        })),
        error: feed.error,
      }
    }
    case 'post.search': {
      const query = topicQuery(String(workflow.input.query ?? workflow.input.message ?? ''), [
        'posts?',
        'community',
      ])
      if (query.length < 2) {
        const feed = await fetchCommunityFeedPage(0, 5)
        return {
          posts: feed.items.map((post) => ({
            id: post.id,
            content: postPreview(post.content),
          })),
          error: feed.error,
        }
      }
      const posts = await searchPosts(query, 5)
      return {
        posts: posts.map((post) => ({ id: post.id, content: postPreview(post.content) })),
      }
    }
    case 'job.search': {
      const jobs = await searchJobs({
        search: topicQuery(String(workflow.input.query ?? ''), ['jobs?', 'openings?', 'roles?']),
        page: 0,
      })
      return {
        jobs: jobs.items.slice(0, 5).map((job) => ({
          id: job.id,
          title: job.title,
          company_name: job.company_name,
          location: job.location,
        })),
        error: jobs.error,
      }
    }
    case 'event.list': {
      const events = await fetchUpcomingEvents(0)
      return {
        events: events.items.slice(0, 5).map((event) => ({
          id: event.id,
          title: event.title,
          start_time: event.start_time,
        })),
        error: events.error,
      }
    }
    case 'group.list': {
      const groups = await fetchGroups(0, topicQuery(String(workflow.input.query ?? ''), ['groups?']))
      return {
        groups: groups.items.slice(0, 5).map((group) => ({
          id: group.id,
          title: group.title || group.name,
        })),
        error: groups.error,
      }
    }
    case 'course.search': {
      const query = topicQuery(String(workflow.input.query ?? ''), [
        'class(?:es)?',
        'courses?',
        'programs?',
      ])
      if (query) {
        const found = await searchPrograms(query, 5)
        return {
          programs: found.programs.map((program) => ({ id: program.id, title: program.title })),
          error: found.error,
        }
      }
      const page = await fetchPublishedProgramsPage(0, 5)
      return {
        programs: page.programs.map((program) => ({ id: program.id, title: program.title })),
        error: page.error,
      }
    }
    case 'course.enrolled': {
      if (!userId) throw new Error('Sign in to see your classes.')
      const enrolled = await fetchEnrolledPrograms(userId)
      return {
        programs: enrolled.programs.map((program) => ({ id: program.id, title: program.title })),
        error: enrolled.error,
      }
    }
    case 'meeting.list': {
      if (!userId) throw new Error('Sign in to see your meetings.')
      const meetings = await fetchMyMeetings(userId)
      return {
        meetings: meetings.slice(0, 5).map((meeting) => ({
          id: meeting.id,
          title: meeting.title,
          scheduled_at: meeting.scheduled_at ?? null,
        })),
      }
    }
    case 'chat.list': {
      if (!userId) throw new Error('Sign in to see your chats.')
      const chats = await fetchUserChats(userId)
      return {
        chats: chats.items.slice(0, 8).map((chat) => ({
          id: chat.id,
          name: chat.name,
          lastMessage: chat.lastMessage,
        })),
        error: chats.error,
      }
    }
    case 'chat.messages': {
      if (!userId) throw new Error('Sign in to read this conversation.')
      const chatId = String(workflow.input.chatId ?? '')
      if (!chatId) throw new Error('Open a conversation first.')
      await requireParticipant(chatId, userId)
      const messages = await fetchMessages(chatId, { limit: 8 })
      return {
        chatId,
        messages: messages.items.map((message) => ({
          id: message.id,
          content: message.content,
          senderId: message.senderId,
        })),
        error: messages.error,
      }
    }
    case 'notification.list': {
      if (!userId) throw new Error('Sign in to see your notifications.')
      const notifications = await fetchNotifications(userId, 0)
      return {
        notifications: notifications.items.slice(0, 8).map((row) => ({
          id: row.id,
          title: row.title,
          message: formatSecurityAlertMessage(row.message, row.type) ?? row.message,
          read: row.read,
        })),
        error: notifications.error,
      }
    }
    case 'help.search': {
      const query = topicQuery(String(workflow.input.query ?? workflow.input.message ?? ''), [
        'help',
        'articles?',
        'faq',
        'customer',
        'seller',
        'support',
        'search',
      ])
      const articles = await fetchHelpArticles({ query })
      return {
        articles: articles.articles.slice(0, 5).map((article) => ({
          id: article.id,
          title: article.title,
        })),
        error: articles.error,
      }
    }
    default:
      return {}
  }
}

export async function runSherpaDomainWrite(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
): Promise<Record<string, unknown>> {
  const userId = trustedUserId(actor)
  if (!userId) throw new Error('Sign in to continue with this action.')

  if (workflow.tool === 'post.save_draft') {
    const content = String(workflow.input.body ?? workflow.input.message ?? '').trim()
    if (!content) throw new Error('Add post text before saving the draft.')
    await saveComposeDraft({ content })
    return { content }
  }

  if (workflow.tool === 'post.comment') {
    const postId = String(workflow.input.postId ?? '')
    const comment = String(workflow.input.comment ?? '').trim()
    if (!postId || !comment) throw new Error('Open a post and add a comment first.')
    const saved = await addPostComment(userId, postId, comment)
    if (saved.error) throw new Error(saved.error)
    return { postId, comment }
  }

  if (workflow.tool === 'post.react') {
    const postId = String(workflow.input.postId ?? '')
    if (!postId) throw new Error('Open a post first.')
    const saved = await setPostReaction(userId, postId, 'like')
    if (saved.error) throw new Error(saved.error)
    return { postId, reaction: 'like' }
  }

  if (workflow.tool === 'job.save') {
    const jobId = String(workflow.input.jobId ?? '')
    if (!jobId) throw new Error('Open a job first.')
    const saved = await saveJob(jobId, userId)
    if (saved.error) throw new Error(saved.error)
    return { jobId }
  }

  if (workflow.tool === 'job.apply') {
    const jobId = String(workflow.input.jobId ?? '')
    if (!jobId) throw new Error('Open a job first.')
    const applied = await applyToJob(jobId, userId, {
      coverLetter: String(workflow.input.comment ?? '').trim() || undefined,
    })
    if (applied.error) throw new Error(applied.error)
    return { jobId }
  }

  if (workflow.tool === 'job.create') {
    const title = String(workflow.input.title ?? '').trim()
    const companyName = String(workflow.input.companyName ?? '').trim()
    const location = String(workflow.input.location ?? '').trim()
    const description = String(workflow.input.body ?? workflow.input.message ?? '').trim()
    if (!title || !companyName || !location) throw new Error('Add the job title, company, and location.')
    const created = await createJob(userId, {
      title,
      companyName,
      description: description || title,
      location,
      jobType: 'full_time',
      experienceLevel: 'mid',
      isRemote: /remote/i.test(location),
    })
    if (created.error || !created.data?.id) throw new Error(created.error || 'Could not post the job.')
    return { jobId: created.data.id, title }
  }

  if (workflow.tool === 'event.register') {
    const eventId = String(workflow.input.eventId ?? '')
    if (!eventId) throw new Error('Open an event first.')
    const registered = await registerForEvent(eventId, userId)
    if (registered.error) throw new Error(registered.error)
    return { eventId }
  }

  if (workflow.tool === 'event.create') {
    const title = String(workflow.input.title ?? '').trim()
    const startRaw = String(workflow.input.startAt ?? '').trim()
    const start = new Date(startRaw)
    if (!title || Number.isNaN(start.getTime())) throw new Error('Add an event title and a valid start time.')
    const created = await createEvent(userId, {
      title,
      description: String(workflow.input.body ?? '').trim() || undefined,
      startTime: start.toISOString(),
      isOnline: true,
      isFree: true,
    })
    if (created.error || !created.data?.id) throw new Error(created.error || 'Could not create the event.')
    return { eventId: created.data.id, title }
  }

  if (workflow.tool === 'group.join') {
    const groupId = String(workflow.input.groupId ?? '')
    if (!groupId) throw new Error('Open a group first.')
    const group = await fetchGroup(groupId)
    if (!group.data) throw new Error(group.error || 'That group was not found.')
    const joined = await joinGroup(groupId, userId, group.data.group_type)
    if (joined.error) throw new Error(joined.error)
    return { groupId, pending: Boolean(joined.pending) }
  }

  if (workflow.tool === 'group.create') {
    const title = String(workflow.input.title ?? '').trim()
    if (!title) throw new Error('Add a group name first.')
    const created = await createGroup(userId, {
      name: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'group',
      title,
      description: String(workflow.input.body ?? '').trim() || undefined,
      groupType: 'public',
    })
    if (created.error || !created.data?.id) throw new Error(created.error || 'Could not create the group.')
    return { groupId: created.data.id, title }
  }

  if (workflow.tool === 'profile.follow') {
    const handle = String(workflow.input.profileId ?? workflow.input.profileHandle ?? '')
    if (!handle) throw new Error('Open a member profile first.')
    const followingId = await resolveProfileId(handle)
    if (followingId === userId) throw new Error('You cannot follow your own profile.')
    const followed = await followProfile(userId, followingId)
    if (followed.error) throw new Error(followed.error)
    return { followingId }
  }

  if (workflow.tool === 'shop.follow') {
    const slug = String(workflow.input.shopSlug ?? '')
    if (!slug) throw new Error('Open a shop first.')
    const shop = await getShopBySlug(slug)
    if (!shop.data?.id) throw new Error(shop.error || 'That shop was not found.')
    const followed = await followShop(userId, shop.data.id)
    if (followed.error) throw new Error(followed.error)
    return { shopId: shop.data.id, shopSlug: slug }
  }

  if (workflow.tool === 'course.enroll') {
    const courseId = await resolveProgramId(
      String(workflow.input.programId ?? '') || undefined,
      String(workflow.input.programSlug ?? '') || undefined,
    )
    const enrolled = await enrollInCourse({ courseId, userId })
    if (enrolled.error) throw new Error(enrolled.error)
    return { courseId, enrollmentId: enrolled.enrollmentId }
  }

  if (workflow.tool === 'meeting.create') {
    let title = String(workflow.input.title ?? '').trim()
    let description = String(workflow.input.body ?? workflow.input.message ?? '').trim()
    let scheduledAt: string | undefined
    try {
      const draft = await draftMeetingWithAi({ prompt: String(workflow.input.message ?? title) })
      if (!title) title = draft.title
      if (draft.description) description = draft.description
      if (draft.scheduledAt) scheduledAt = draft.scheduledAt
    } catch {
      // Keep the member’s own words if the draft helper is unavailable.
    }
    if (!title) throw new Error('Add a meeting title first.')
    const meeting = await createMeeting(userId, {
      title,
      description,
      scheduledAt,
      startNow: !scheduledAt,
    })
    return { meetingId: meeting.id, title: meeting.title, meetingCode: meeting.meeting_code }
  }

  if (workflow.tool === 'meeting.cancel') {
    const meetingId = await resolveMeetingId(String(workflow.input.meetingId ?? ''))
    await cancelMeeting(meetingId)
    return { meetingId }
  }

  if (workflow.tool === 'chat.message.send') {
    const chatId = String(workflow.input.chatId ?? '')
    const content = String(workflow.input.comment ?? '').trim()
    if (!chatId || !content) throw new Error('Open a conversation and add a message first.')
    await requireParticipant(chatId, userId)
    const sent = await sendMessage({ conversationId: chatId, senderId: userId, content })
    if (sent.error || !sent.messageId) throw new Error(sent.error || 'Could not send the message.')
    return { chatId, messageId: sent.messageId, content }
  }

  throw new Error('That action is not available in SHERPA yet.')
}

export async function verifySherpaDomainWrite(
  workflow: SherpaWorkflow,
  actor: SherpaActor,
  result: Record<string, unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = trustedUserId(actor)
  if (!userId) return { ok: false, error: 'Sign in to continue with this action.' }

  if (workflow.tool === 'post.save_draft') {
    return String(result.content ?? '').trim() ? { ok: true } : { ok: false, error: 'Draft was not saved.' }
  }
  if (workflow.tool === 'post.comment') {
    const { data } = await supabase
      .from('comments')
      .select('id')
      .eq('user_id', userId)
      .eq('post_id', String(result.postId ?? ''))
      .eq('content', String(result.comment ?? ''))
      .limit(1)
    return data?.length ? { ok: true } : { ok: false, error: 'Comment was not saved.' }
  }
  if (workflow.tool === 'post.react') {
    const { data } = await supabase
      .from('post_reactions')
      .select('id')
      .eq('user_id', userId)
      .eq('post_id', String(result.postId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Reaction was not saved.' }
  }
  if (workflow.tool === 'job.save') {
    const { data } = await supabase
      .from('saved_jobs')
      .select('job_id')
      .eq('user_id', userId)
      .eq('job_id', String(result.jobId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Job was not saved.' }
  }
  if (workflow.tool === 'job.apply') {
    const { data } = await supabase
      .from('job_applications')
      .select('id')
      .eq('user_id', userId)
      .eq('job_id', String(result.jobId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Application was not saved.' }
  }
  if (workflow.tool === 'job.create') {
    const { data } = await supabase
      .from('jobs')
      .select('id, posted_by')
      .eq('id', String(result.jobId ?? ''))
      .maybeSingle()
    return data?.posted_by === userId ? { ok: true } : { ok: false, error: 'Job was not saved.' }
  }
  if (workflow.tool === 'event.register') {
    const { data } = await supabase
      .from('event_registrations')
      .select('id')
      .eq('user_id', userId)
      .eq('event_id', String(result.eventId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Event registration was not saved.' }
  }
  if (workflow.tool === 'event.create') {
    const { data } = await supabase
      .from('events')
      .select('id, organizer_id')
      .eq('id', String(result.eventId ?? ''))
      .maybeSingle()
    return data?.organizer_id === userId ? { ok: true } : { ok: false, error: 'Event was not saved.' }
  }
  if (workflow.tool === 'group.join') {
    const groupId = String(result.groupId ?? '')
    const { data: member } = await supabase
      .from('group_members')
      .select('id')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .limit(1)
    if (member?.length) return { ok: true }
    const { data: request } = await supabase
      .from('group_join_requests')
      .select('id')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .eq('status', 'pending')
      .limit(1)
    return request?.length ? { ok: true } : { ok: false, error: 'Group join was not saved.' }
  }
  if (workflow.tool === 'group.create') {
    const { data } = await supabase
      .from('groups')
      .select('id, created_by')
      .eq('id', String(result.groupId ?? ''))
      .maybeSingle()
    return data?.created_by === userId ? { ok: true } : { ok: false, error: 'Group was not saved.' }
  }
  if (workflow.tool === 'profile.follow') {
    const { data } = await supabase
      .from('follows')
      .select('id')
      .eq('follower_id', userId)
      .eq('following_id', String(result.followingId ?? ''))
      .limit(1)
    return data?.length ? { ok: true } : { ok: false, error: 'Follow was not saved.' }
  }
  if (workflow.tool === 'shop.follow') {
    const { data } = await supabase
      .from('shop_follows')
      .select('shop_id')
      .eq('user_id', userId)
      .eq('shop_id', String(result.shopId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Shop follow was not saved.' }
  }
  if (workflow.tool === 'course.enroll') {
    const { data } = await supabase
      .from('class_enrollment')
      .select('id')
      .eq('user_id', userId)
      .eq('course_id', String(result.courseId ?? ''))
      .maybeSingle()
    return data ? { ok: true } : { ok: false, error: 'Enrollment was not saved.' }
  }
  if (workflow.tool === 'meeting.create') {
    const meeting = await fetchMeetingById(String(result.meetingId ?? ''))
    return meeting?.host_id === userId ? { ok: true } : { ok: false, error: 'Meeting was not saved.' }
  }
  if (workflow.tool === 'meeting.cancel') {
    const meeting = await fetchMeetingById(String(result.meetingId ?? ''))
    return meeting?.status === 'cancelled' || !meeting
      ? { ok: true }
      : { ok: false, error: 'Meeting was not cancelled.' }
  }
  if (workflow.tool === 'chat.message.send') {
    const { data } = await supabase
      .from('messages')
      .select('id, sender_id, conversation_id')
      .eq('id', String(result.messageId ?? ''))
      .maybeSingle()
    return data?.sender_id === userId && data.conversation_id === result.chatId
      ? { ok: true }
      : { ok: false, error: 'Message was not saved.' }
  }
  return { ok: true }
}
