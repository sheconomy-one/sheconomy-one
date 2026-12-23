/** Phone: 1 column. Tablet / middle: 2. Wide web: 3. Native never uses the desktop marketing grid. */
export function sellerLandingBenefitColumns(width: number, isWideLayout: boolean) {
  if (isWideLayout) return 3
  if (width >= 700) return 2
  return 1
}

export function sellerLandingBenefitCardWidth(
  width: number,
  columns: number,
  gutter: number,
) {
  if (columns <= 1) return '100%' as const
  const content = Math.min(Math.max(width - gutter * 2, 280), 1100)
  const gap = 16
  // Tamagui `$4` is 18px; keep a 1px cushion so two/three cards stay on one row.
  return Math.max(240, Math.floor((content - gap * (columns - 1)) / columns) - 2)
}

export function sellerLandingIsWideLayout(isNative: boolean, width: number, desktopMinWidth = 1021) {
  return !isNative && width >= desktopMinWidth
}
