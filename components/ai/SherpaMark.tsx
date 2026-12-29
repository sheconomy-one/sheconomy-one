import Svg, { Path } from 'react-native-svg'

type SherpaMarkProps = {
  size?: number
  color?: string
}

/**
 * SHERPA mark: a guiding star over a mountain ridge.
 * Used on the tab, FAB, and Ask SHERPA actions so the assistant is distinct
 * from generic Sparkles affordances.
 */
export function SherpaMark({ size = 22, color = '#fff' }: SherpaMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M12 2.4 13.15 5.7h3.45l-2.8 2.05 1.07 3.32L12 9.05 9.13 11.07l1.07-3.32-2.8-2.05h3.45L12 2.4Z"
        fill={color}
      />
      <Path
        d="M3.6 20.2 9.15 11.4l2.85 3.85 2.85-3.85 5.55 8.8H3.6Z"
        fill={color}
      />
    </Svg>
  )
}
