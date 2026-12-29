import { useEffect, useRef, useState } from 'react'
import { Platform, type TextInput } from 'react-native'

import { Input } from '~/components/ui/Input'
import { Icons, XStack } from '~/components/ui/chrome'
import { recordAppSearchTerm } from '~/lib/search/history'
import type { SearchScope } from '~/lib/search/types'
import { appRoutes } from '~/lib/routes'
import { navigateApp } from '~/lib/platform/navigate'
import { marketplaceSearchFieldStyle } from '~/lib/theme/surfaces'
import { useAppUi } from '~/lib/theme/useAppUi'

type ScreenSearchFieldProps = {
  value: string
  onChangeText: (value: string) => void
  placeholder?: string
  /** When set, Enter/submit opens unified `/search` for this scope. */
  unifiedScope?: SearchScope
  onSubmit?: () => void
  /** Pill shape (default) or flat inside a parent card. */
  variant?: 'pill' | 'plain'
  /** Show clear button when value is non-empty. */
  clearable?: boolean
  autoFocus?: boolean
}

/**
 * Inline search bar used on list screens — same debounce/submit behavior as the header omnibox.
 */
export function ScreenSearchField({
  value,
  onChangeText,
  placeholder = 'Search',
  unifiedScope,
  onSubmit,
  variant = 'pill',
  clearable = true,
  autoFocus = false,
}: ScreenSearchFieldProps) {
  const ui = useAppUi()
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<TextInput | null>(null)
  const deferredFocus = autoFocus && Platform.OS !== 'web'

  useEffect(() => {
    if (!deferredFocus) return
    // Native sheets drop an immediate autoFocus while they are still animating in.
    const timer = setTimeout(() => inputRef.current?.focus(), 350)
    return () => clearTimeout(timer)
  }, [deferredFocus])

  function handleSubmit() {
    const trimmed = value.trim()
    if (unifiedScope && trimmed) {
      recordAppSearchTerm(trimmed)
      navigateApp(appRoutes.search(trimmed, unifiedScope) as never)
    }
    onSubmit?.()
  }

  const isPlain = variant === 'plain'
  const shellStyle = isPlain ? undefined : marketplaceSearchFieldStyle(ui, focused)

  return (
    <XStack
      alignItems="center"
      gap={8}
      paddingHorizontal={isPlain ? 0 : 12}
      paddingVertical={0}
      height={isPlain ? undefined : 42}
      minHeight={isPlain ? undefined : 42}
      borderRadius={isPlain ? 0 : 999}
      borderWidth={isPlain ? 0 : 2}
      borderColor={isPlain ? undefined : focused ? ui.brand : ui.inputBorder}
      backgroundColor={isPlain ? 'transparent' : ui.surface}
      width="100%"
      style={shellStyle}
    >
      <Icons.Search size={isPlain ? 18 : 16} color={ui.textMuted} flexShrink={0} />

      <Input
        ref={inputRef}
        flex={1}
        minWidth={0}
        unstyled
        value={value}
        autoFocus={autoFocus && !deferredFocus}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={handleSubmit}
        returnKeyType="search"
        placeholder={placeholder}
        borderWidth={0}
        backgroundColor="transparent"
        paddingHorizontal={0}
        fontSize={14}
        color={ui.text}
        placeholderTextColor={ui.textMuted}
      />

      {clearable && value.length > 0 ? (
        <XStack
          width={28}
          height={28}
          flexShrink={0}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          cursor="pointer"
          hoverStyle={{ backgroundColor: ui.surfaceHover }}
          pressStyle={{ opacity: 0.8 }}
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          aria-label="Clear search"
        >
          <Icons.X size={14} color={ui.textMuted} />
        </XStack>
      ) : null}
    </XStack>
  )
}
