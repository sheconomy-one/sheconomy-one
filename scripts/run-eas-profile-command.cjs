const { spawnSync } = require('node:child_process')
const path = require('node:path')

function createProfileEnvironment(profileName, executable, args, currentEnv = process.env) {
  const profile = require('../eas.json').build[profileName]
  if (!profile?.env) {
    throw new Error(`Unknown EAS build profile: ${profileName}`)
  }

  const existingNodeOptions = (currentEnv.NODE_OPTIONS ?? '')
    .replace(/--max-old-space-size=\d+/g, '')
    .trim()
  const env = {
    ...currentEnv,
    ...profile.env,
    EAS_BUILD_PROFILE: profileName,
    NODE_OPTIONS: [existingNodeOptions, '--max-old-space-size=8192'].filter(Boolean).join(' '),
  }

  if (executable === 'yarn' && args[0] === 'eas' && args[1] === 'update') {
    env.EAS_BUILD = '1'
  }

  return env
}

function runProfileCommand() {
  const [profileName, executable, ...args] = process.argv.slice(2)
  if (!profileName || !executable) {
    throw new Error('Usage: run-eas-profile-command.cjs <profile> <command> [args...]')
  }

  const result = spawnSync(executable, args, {
    cwd: path.resolve(__dirname, '..'),
    env: createProfileEnvironment(profileName, executable, args),
    stdio: 'inherit',
  })

  if (result.error) {
    throw new Error(`Failed to run ${executable}: ${result.error.message}`)
  }
  process.exit(result.status ?? 1)
}

if (require.main === module) {
  runProfileCommand()
}

module.exports = { createProfileEnvironment }
