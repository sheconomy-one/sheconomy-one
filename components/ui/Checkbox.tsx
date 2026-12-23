import { forwardRef } from 'react'
import type { ComponentType } from 'react'
import { Platform } from 'react-native'
import type { GetProps } from 'tamagui'
import { Checkbox as TCheckbox } from 'tamagui'
import { Check } from '~/components/ui/icons'
import { BRAND_THEME } from '~/config/tokens'

// Checkbox's own prop type omits 'animation' despite supporting it at
// runtime — a known typing gap in some Tamagui compound components (see
// `looseStyle` in config/tokens.ts for the styled()-call equivalent fix).
// Rendering through an untyped alias sidesteps it here without weakening
// our own exported `GetProps<typeof TCheckbox>`-based prop type.
const AnyCheckbox = TCheckbox as unknown as ComponentType<any> & {
  Indicator: typeof TCheckbox.Indicator
}

export const Checkbox = forwardRef<any, GetProps<typeof TCheckbox>>(function Checkbox(
  props,
  ref
) {
  const label =
    (props as { 'aria-label'?: string; accessibilityLabel?: string })['aria-label'] ??
    (props as { accessibilityLabel?: string }).accessibilityLabel ??
    'Checkbox'

  return (
    <AnyCheckbox
      ref={ref}
      theme={BRAND_THEME}
      size="$5"
      borderRadius="$3"
      borderWidth={1.5}
      borderColor="$borderColor"
      backgroundColor="$background"
      animation="quick"
      {...props}
      aria-label={label}
      accessibilityLabel={label}
    >
      {Platform.OS === 'web' ? (
        <span
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            padding: 0,
            margin: -1,
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            whiteSpace: 'nowrap',
            border: 0,
          }}
        >
          {label}
        </span>
      ) : null}
      <AnyCheckbox.Indicator backgroundColor="$color9" borderColor="$color9">
        <Check size={14} color="$color1" strokeWidth={3} />
      </AnyCheckbox.Indicator>
    </AnyCheckbox>
  )
})

Checkbox.displayName = 'Checkbox'