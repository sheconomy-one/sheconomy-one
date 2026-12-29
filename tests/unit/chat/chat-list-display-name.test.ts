import { describe, expect, it } from 'vitest'

import { chatListDisplayName } from '~/chat/lib/chats'

describe('chatListDisplayName', () => {
  it('uses a trimmed chat name when present', () => {
    expect(chatListDisplayName({ chat_name: '  Priya  ', other_user_name: 'Other' })).toBe('Priya')
  })

  it('falls back to the other person when the chat name is blank', () => {
    expect(
      chatListDisplayName({ chat_name: '   ', other_user_name: 'SHE8445HCWK', chat_type: 'direct' }),
    ).toBe('SHE8445HCWK')
  })

  it('uses a stable fallback when both names are blank', () => {
    expect(chatListDisplayName({ chat_name: '', other_user_name: '', chat_type: 'direct' })).toBe(
      'Chat',
    )
    expect(chatListDisplayName({ chat_name: null, other_user_name: null, chat_type: 'group' })).toBe(
      'Group chat',
    )
  })
})
