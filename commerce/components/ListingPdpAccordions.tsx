import { useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

import {
  Icons,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { SeeMoreCollapse } from '~/commerce/components/SeeMoreCollapse'
import { useAppUi } from '~/lib/theme/useAppUi'

export type ListingPdpAccordionSection = {
  id: string
  title: string
  content: ReactNode
  /** Override collapsed height for this section’s See more. */
  collapsedHeight?: number
}

type ListingPdpAccordionsProps = {
  sections: ListingPdpAccordionSection[]
  /** Section open by default (Description). */
  defaultValue?: string
}

function panelId(sectionId: string) {
  return `pdp-accordion-panel-${sectionId}`
}

function triggerId(sectionId: string) {
  return `pdp-accordion-trigger-${sectionId}`
}

/**
 * Marketplace PDP accordions — Description, Specification, etc.
 * Every open section body uses See more / See less.
 *
 * Tamagui Accordion emits `aria-controls` pointing at ids that never land in
 * the DOM, which fails Lighthouse `aria-valid-attr-value`. Own the ids here.
 */
export function ListingPdpAccordions({
  sections,
  defaultValue,
}: ListingPdpAccordionsProps) {
  const ui = useAppUi()
  const initial = defaultValue ?? sections[0]?.id ?? ''
  const [value, setValue] = useState(initial)

  if (!sections.length) return null

  return (
    <YStack width="100%" paddingHorizontal="$4" paddingTop="$1" paddingBottom="$2">
      {sections.map((section, index) => {
        const isOpen = value === section.id
        const contentId = panelId(section.id)
        const headerId = triggerId(section.id)
        return (
          <YStack
            key={section.id}
            borderBottomWidth={index < sections.length - 1 ? 1 : 0}
            borderBottomColor={ui.panelBorder}
            overflow="hidden"
            backgroundColor="transparent"
          >
            <XStack
              nativeID={headerId}
              {...(Platform.OS === 'web'
                ? ({
                    id: headerId,
                    role: 'button',
                    tabIndex: 0,
                    'aria-expanded': isOpen,
                    'aria-controls': contentId,
                  } as Record<string, unknown>)
                : {
                    accessibilityRole: 'button' as const,
                    accessibilityState: { expanded: isOpen },
                  })}
              backgroundColor="transparent"
              paddingHorizontal={0}
              paddingVertical="$3.5"
              width="100%"
              alignItems="center"
              justifyContent="space-between"
              cursor="pointer"
              hoverStyle={{ backgroundColor: 'transparent' }}
              pressStyle={{ backgroundColor: 'transparent', opacity: 0.85 }}
              onPress={() => setValue(isOpen ? '' : section.id)}
            >
              <Text
                fontSize={16}
                fontWeight="700"
                color={ui.text}
                flex={1}
                style={{ textAlign: 'left' }}
                letterSpacing={-0.2}
              >
                {section.title}
              </Text>
              {isOpen ? (
                <Icons.ChevronUp size={18} color={ui.textMuted} />
              ) : (
                <Icons.ChevronDown size={18} color={ui.textMuted} />
              )}
            </XStack>
            <YStack
              nativeID={contentId}
              {...(Platform.OS === 'web'
                ? ({
                    id: contentId,
                    role: 'region',
                    'aria-labelledby': headerId,
                  } as Record<string, unknown>)
                : null)}
              display={isOpen ? 'flex' : 'none'}
              backgroundColor="transparent"
              paddingHorizontal={0}
              paddingTop={0}
              paddingBottom="$4"
              alignItems="stretch"
              width="100%"
              maxWidth="100%"
              style={{ textAlign: 'justify' }}
            >
              <SeeMoreCollapse collapsedHeight={section.collapsedHeight ?? 168}>
                <YStack width="100%" maxWidth="100%" alignSelf="stretch" alignItems="stretch">
                  {section.content}
                </YStack>
              </SeeMoreCollapse>
            </YStack>
          </YStack>
        )
      })}
    </YStack>
  )
}
