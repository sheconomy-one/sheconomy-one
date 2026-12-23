import { describe, expect, it } from 'vitest'

import { canAccessStaffPath } from '~/features/admin/staff-console'
import { USER_ROLES } from '~/lib/profile/profile.type'

describe('SHERPA admin console access', () => {
  it('allows admins and blocks members, vendors, and other staff roles', () => {
    expect(canAccessStaffPath(USER_ROLES.ADMIN, '/admin/sherpa')).toBe(true)
    expect(canAccessStaffPath(USER_ROLES.FINANCE, '/admin/sherpa')).toBe(false)
    expect(canAccessStaffPath(USER_ROLES.SELLER, '/admin/sherpa')).toBe(false)
    expect(canAccessStaffPath(USER_ROLES.USER, '/admin/sherpa')).toBe(false)
    expect(canAccessStaffPath(USER_ROLES.VENDOR, '/admin/sherpa')).toBe(false)
  })
})
