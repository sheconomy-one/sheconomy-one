import { AppUsageTracker } from '~/components/analytics/AppUsageTracker'
import { ExternalAnalyticsTracker } from '~/components/analytics/ExternalAnalyticsTracker'
import { InAppNotificationHost } from '~/components/notifications/InAppNotificationHost'
import { PushForegroundNotificationHost } from '~/components/notifications/PushForegroundNotificationHost'
import { PushSubscribePromptHost } from '~/components/notifications/PushSubscribePromptHost'
import { AppBootstrapPrefetch } from '~/components/navigation/AppBootstrapPrefetch'
import { RouteWarmup } from '~/components/navigation/RouteWarmup'
import { PwaBootstrap } from '~/components/pwa/PwaBootstrap'
import { AutomaticUpdateManager } from '~/components/system/AutomaticUpdateManager'
import { OpenInAppHost } from '~/components/system/OpenInAppHost'

export default function DeferredAppHosts() {
  return (
    <>
      <AutomaticUpdateManager />
      <OpenInAppHost />
      <PwaBootstrap />
      <InAppNotificationHost />
      <PushForegroundNotificationHost />
      <PushSubscribePromptHost />
      <AppUsageTracker />
      <ExternalAnalyticsTracker />
      <RouteWarmup />
      <AppBootstrapPrefetch />
    </>
  )
}
