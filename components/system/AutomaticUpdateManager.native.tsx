import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, InteractionManager, type AppStateStatus } from 'react-native'
import * as Updates from 'expo-updates'

import { MaintenanceScreen } from '~/components/system/MaintenanceScreen'
import { createNativeUpdateServiceDeps } from '~/lib/updates/create-native-deps'
import { markUpdateApplied, runUpdateCheck } from '~/lib/updates'
import { UPDATE_CHECK_STARTUP_DELAY_MS } from '~/lib/updates/constants'

/**
 * Native (iOS / Android) OTA manager — checks on launch and resume,
 * downloads updates silently, and lets Expo Updates activate them on the next
 * normal app launch. It never forces a restart while someone is using the app.
 * Keeps running while ForceUpdateGate blocks the app, so fixes still reach
 * installs below the minimum store version.
 */
export function AutomaticUpdateManager() {
  const depsRef = useRef(createNativeUpdateServiceDeps())
  const [maintenanceMessage, setMaintenanceMessage] = useState<string | null>(null)

  const check = useCallback(async (force = false) => {
    const deps = depsRef.current
    if (deps.isDev || !Updates.isEnabled) return

    const result = await runUpdateCheck(deps, { force })

    if (result.kind === 'maintenance') {
      setMaintenanceMessage(result.message)
    } else if (result.kind === 'downloaded') {
      deps.log(
        'info',
        'Update downloaded in background; it will be used on the next app launch.',
        {
          updateId: result.updateId,
          critical: result.critical,
        },
      )
    }
  }, [])

  useEffect(() => {
    const deps = depsRef.current
    if (deps.isDev || !Updates.isEnabled) return

    // Local Release installs historically omitted the EAS channel; without
    // expo-channel-name, checkForUpdateAsync never sees production OTAs.
    if (!Updates.channel) {
      console.warn(
        '[updates] No EAS channel on this binary — ensure EXUpdatesRequestHeaders / UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY set expo-channel-name=production',
      )
    }

    void markUpdateApplied(deps, Updates.updateId ?? null)

    // Defer first check so home/network aren't competing with OTA download on cold start.
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const interaction = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        // Force the first check so a cooldown from a previous session cannot
        // leave App Store iOS on the embedded bundle after a production OTA.
        if (!cancelled) void check(true)
      }, UPDATE_CHECK_STARTUP_DELAY_MS)
    })

    let lastState: AppStateStatus = AppState.currentState
    const subscription = AppState.addEventListener('change', (next) => {
      if (lastState.match(/inactive|background/) && next === 'active') {
        void check(false)
      }
      lastState = next
    })

    return () => {
      cancelled = true
      interaction.cancel?.()
      if (timer) clearTimeout(timer)
      subscription.remove()
    }
  }, [check])

  if (maintenanceMessage) {
    return (
      <MaintenanceScreen
        message={maintenanceMessage}
        onRetry={() => {
          setMaintenanceMessage(null)
          void check(true)
        }}
      />
    )
  }

  return null
}

export default AutomaticUpdateManager
