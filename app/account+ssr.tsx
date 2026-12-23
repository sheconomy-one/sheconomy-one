import { AccountSettingsPanel } from '~/screens/settings/AccountSettingsPanel'

/** Legacy `/account` URL — render the account panel on first paint. */
export default function AccountAliasRoute() {
  return <AccountSettingsPanel />
}
