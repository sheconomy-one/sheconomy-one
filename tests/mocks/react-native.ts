;(globalThis as { __DEV__?: boolean }).__DEV__ = true

export const Platform = {
  OS: 'web' as const,
  select: <T,>(spec: { web?: T; default?: T; ios?: T; android?: T }) =>
    spec.web ?? spec.default,
}

export const Linking = {
  canOpenURL: async (_url: string) => true,
  openURL: async (_url: string) => {},
  getInitialURL: async () => null as string | null,
  addEventListener: (_type: string, _handler: (event: { url: string }) => void) => ({
    remove: () => {},
  }),
}

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T) => styles,
  flatten: (style: unknown) => style,
  hairlineWidth: 1,
}

export function View(_props: Record<string, unknown>) {
  return null
}

export function Text(_props: Record<string, unknown>) {
  return null
}

export const Alert = {
  alert: () => {},
}

export const AppState = {
  currentState: 'active',
  addEventListener: () => ({ remove: () => {} }),
}
