import { AppLink } from '~/components/navigation/AppLink'
import { Button, Text, YStack } from '~/components/ui/chrome'
import { usePageSeo } from '~/components/seo/RouteSeo'
import { useAppUi } from '~/lib/theme/useAppUi'

/** Friendly recovery screen for unknown URLs — never a blank SPA shell. */
export default function NotFoundRoute() {
  const ui = useAppUi()
  usePageSeo({
    title: 'Page Not Found',
    description: 'This SHEconomy page is unavailable. Browse the marketplace or return home.',
    noindex: true,
  })

  return (
    <YStack
      flex={1}
      width="100%"
      minHeight={320}
      alignItems="center"
      justifyContent="center"
      padding="$5"
      gap="$3"
    >
      <Text fontSize={28} fontWeight="800" color={ui.text} letterSpacing={-0.4}>
        Page not found
      </Text>
      <Text fontSize={15} color={ui.textMuted} textAlign="center" maxWidth={420} lineHeight={22}>
        The link may be outdated, or the page may have moved. You can keep shopping or go back home.
      </Text>
      <AppLink href="/">
        <Button tone="primary">Back to home</Button>
      </AppLink>
    </YStack>
  )
}
