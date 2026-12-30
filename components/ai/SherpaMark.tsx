import Svg, { Circle, Path } from 'react-native-svg'

type SherpaMarkProps = {
  size?: number
  color?: string
}

/**
 * SHERPA mark: a woman offering help and support.
 * Used on the tab, FAB, and Ask SHERPA actions so the assistant reads as
 * member support rather than a generic sparkle.
 */
export function SherpaMark({ size = 22, color = '#fff' }: SherpaMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden aria-hidden>
      <Circle cx="12" cy="7.1" r="3.15" fill={color} />
      <Path
        d="M8.15 6.35c.2-2.15 1.85-3.55 3.85-3.55 2.05 0 3.7 1.45 3.85 3.6-.95-.55-2.15-.85-3.85-.85-1.65 0-2.85.28-3.85.8Z"
        fill={color}
      />
      <Path
        d="M5.2 20.4c.35-3.55 2.85-5.7 6.8-5.7s6.45 2.15 6.8 5.7H5.2Z"
        fill={color}
      />
      <Path
        d="M16.55 12.15c1.55.15 2.85 1.2 3.35 2.7.2.55-.2 1.1-.78 1.1h-.42c-.28 0-.52-.16-.64-.4-.38-.82-1.12-1.38-2.05-1.5l-.46 1.55c.95.28 1.68.95 2.02 1.85.18.48-.16.98-.68.98h-1.7c-1.55-1.55-1.62-4.05-.14-5.28Z"
        fill={color}
      />
    </Svg>
  )
}
