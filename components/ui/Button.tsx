import { forwardRef } from 'react'
import type { ComponentType } from 'react'
import { Platform } from 'react-native'
import type { GetProps, ThemeName } from 'tamagui'
import { Button as TButton } from 'tamagui'
import { brandColors } from '~/config/brand-colors'
import { BRAND_THEME } from '~/config/tokens'
import { useForcedScheme } from '~/lib/theme/scheme-override'

const AnyButton = TButton as unknown as ComponentType<any>

export type ButtonTone = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'

export type ButtonProps = GetProps<typeof TButton> & {
  /** Semantic color/emphasis — maps to Tamagui's theme system under the hood. */
  tone?: ButtonTone
}

const TONE_STYLE: Record<ButtonTone, Record<string, unknown>> = {
  // Fixed colors: the dark theme's $color1 / $color10 are near-black / pale pink,
  // which fail contrast on the brand fill.
  primary: {
    backgroundColor: brandColors.primary,
    color: '#FFFFFF',
    borderWidth: 0,
    hoverStyle: { backgroundColor: brandColors.primaryDark, y: -1 },
    pressStyle: { backgroundColor: brandColors.primaryDark, scale: 0.98, y: 0 },
  },
  secondary: {
    backgroundColor: '$color3',
    color: '$color12',
    borderWidth: 0,
    hoverStyle: { backgroundColor: '$color4', y: -1 },
    pressStyle: { backgroundColor: '$color4', scale: 0.98, y: 0 },
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '$borderColor',
    color: '$color12',
    hoverStyle: { backgroundColor: '$color2', borderColor: '$color7', color: '$color12', y: -1 },
    pressStyle: { backgroundColor: '$color3', borderColor: '$color7', color: '$color12', scale: 0.98, y: 0 },
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    color: '$color11',
    hoverStyle: { backgroundColor: '$color3', color: '$color12' },
    pressStyle: { backgroundColor: '$color4', color: '$color12', scale: 0.97 },
  },
  destructive: {
    // Tamagui red $color9 / $color1 is ~3.8:1. Keep a dark fill so 14px labels pass AA.
    backgroundColor: '#b91c1c',
    color: '#FFFFFF',
    borderWidth: 0,
    hoverStyle: { backgroundColor: '#991b1b' },
    pressStyle: { backgroundColor: '#991b1b', scale: 0.97 },
  },
}

const CHROMELESS_STYLE: Record<string, unknown> = {
  backgroundColor: 'transparent',
  borderWidth: 0,
  color: '$color12',
  hoverStyle: { backgroundColor: '$color3' },
  pressStyle: { backgroundColor: '$color4', scale: 0.97 },
}

const TONE_THEME: Partial<Record<ButtonTone, ThemeName>> = {
  primary: BRAND_THEME,
  destructive: 'red',
}

/** Join interpolated label pieces so the button gap does not split them apart. */
function mergeLabelParts(children: unknown): unknown {
  if (!Array.isArray(children)) return children
  const merged: unknown[] = []
  for (const child of children.flat()) {
    const isText = typeof child === 'string' || typeof child === 'number'
    const last = merged[merged.length - 1]
    if (isText && typeof last === 'string') merged[merged.length - 1] = last + child
    else merged.push(isText ? String(child) : child)
  }
  return merged.length === 1 && typeof merged[0] === 'string' ? merged[0] : merged
}

/**
 * Premium button — five semantic tones on top of Tamagui's 'Button'
 * primitive. Tamagui already gives us size (`$1`…`$10`), `circular`,
 * `icon`/`iconAfter`, and full keyboard/hover/press states for free; this
 * wrapper adds a softer default shape + a tone system so call sites never
 * need to reach for raw colors.
 */
export const Button = forwardRef<any, ButtonProps>(function Button(
  { tone = 'primary', accessibilityLabel, accessibilityRole, ...props },
  ref
) {
  // Tone fills are explicit props, so they would override Tamagui's chromeless variant.
  const chromeless = !!(props as { chromeless?: boolean }).chromeless
  const forcedScheme = useForcedScheme()
  const toneTheme = chromeless ? undefined : TONE_THEME[tone]
  // Inside a forced-scheme subtree Tamagui may resolve sub-themes from the root scheme.
  const theme = forcedScheme
    ? ((toneTheme ? `${forcedScheme}_${toneTheme}` : forcedScheme) as ThemeName)
    : toneTheme
  const webA11y =
    Platform.OS === 'web'
      ? {
          ...(accessibilityLabel
            ? { 'aria-label': (props as { 'aria-label'?: string })['aria-label'] ?? accessibilityLabel }
            : null),
        }
      : {
          ...(accessibilityLabel ? { accessibilityLabel } : null),
          ...(accessibilityRole ? { accessibilityRole } : null),
        }
  return (
    <AnyButton
      ref={ref}
      theme={theme}
      borderRadius="$7"
      fontWeight="700"
      letterSpacing={0.15}
      animation="quick"
      disabledStyle={{ opacity: 0.5 }}
      // HTML default for <button> inside a form is type=submit, which reloads the page.
      {...({ type: 'button' } as object)}
      {...(chromeless ? CHROMELESS_STYLE : TONE_STYLE[tone])}
      {...props}
      children={mergeLabelParts(props.children)}
      {...webA11y}
    />
  )
})

Button.displayName = 'Button'