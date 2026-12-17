import { createRequire } from 'node:module'

import { describe, expect, it } from 'vitest'

type CreateProfileEnvironment = (
  profileName: string,
  executable: string,
  args: string[],
  currentEnv?: NodeJS.ProcessEnv,
) => NodeJS.ProcessEnv

const require = createRequire(import.meta.url)
const createProfileEnvironment = require(
  '../../../scripts/run-eas-profile-command.cjs',
).createProfileEnvironment as CreateProfileEnvironment

describe('createProfileEnvironment', () => {
  it('uses the selected profile instead of conflicting local variables', () => {
    const env = createProfileEnvironment('production', 'yarn', ['build'], {
      EXPO_PUBLIC_APP_ENV: 'development',
      EXPO_PUBLIC_SUPABASE_URL: 'https://gltdpaejvweihkpvfozd.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: 'local-development-key',
      NODE_OPTIONS: '--max-old-space-size=2048',
    })

    expect(env.EXPO_PUBLIC_APP_ENV).toBe('production')
    expect(env.EXPO_PUBLIC_SUPABASE_URL).toBe('https://zsaqrrzwygzwrlzgymxk.supabase.co')
    expect(env.EXPO_PUBLIC_SUPABASE_ANON_KEY).not.toBe('local-development-key')
    expect(env.EAS_BUILD_PROFILE).toBe('production')
    expect(env.NODE_OPTIONS).toContain('--max-old-space-size=8192')
    expect(env.NODE_OPTIONS).not.toContain('--max-old-space-size=2048')
    expect(env.EAS_BUILD).toBeUndefined()
  })

  it('enables Expo updates configuration when publishing an OTA', () => {
    const env = createProfileEnvironment('production', 'yarn', ['eas', 'update'], {})

    expect(env.EAS_BUILD).toBe('1')
    expect(env.EAS_BUILD_PROFILE).toBe('production')
  })
})
