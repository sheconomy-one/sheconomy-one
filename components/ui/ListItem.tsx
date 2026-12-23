import { forwardRef, type ReactNode } from 'react'
import type { GetProps } from 'tamagui'
import { XStack, YStack } from 'tamagui'

import { Text } from '~/components/ui/Text'
import { radius } from '~/config/tokens'

type ListItemProps = GetProps<typeof XStack> & {
  icon?: ReactNode
  iconAfter?: ReactNode
  title?: ReactNode
  subTitle?: ReactNode
}

export const ListItem = forwardRef<any, ListItemProps>(function ListItem(
  { icon, iconAfter, title, subTitle, ...props },
  ref,
) {
  const interactive = Boolean(props.onPress || props.onLongPress)
  return (
    <XStack
      ref={ref}
      alignItems="center"
      gap="$3"
      backgroundColor="transparent"
      borderRadius={radius.chip}
      paddingVertical="$3"
      paddingHorizontal="$3.5"
      animation="smooth"
      hoverStyle={{ backgroundColor: '$color3', x: 2 }}
      pressStyle={{ backgroundColor: '$color4', scale: 0.99, x: 0 }}
      cursor={interactive ? 'pointer' : undefined}
      role={interactive ? 'button' : undefined}
      {...props}
    >
      {icon}
      <YStack flex={1} minWidth={0} gap={2}>
        {typeof title === 'string' || typeof title === 'number' ? (
          <Text fontWeight="600" color="$color12">
            {title}
          </Text>
        ) : (
          title
        )}
        {typeof subTitle === 'string' || typeof subTitle === 'number' ? (
          <Text fontSize={13} color="$color12">
            {subTitle}
          </Text>
        ) : (
          subTitle
        )}
      </YStack>
      {iconAfter}
    </XStack>
  )
})

ListItem.displayName = 'ListItem'
