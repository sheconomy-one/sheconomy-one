import { Platform, Share } from 'react-native'

import { copyToClipboard } from '~/lib/platform/clipboard'

export type ShareTextResult = 'shared' | 'copied' | 'cancelled' | 'failed'

/** System share sheet, falling back to the clipboard where sharing is unsupported. */
export async function shareText(content: {
  title?: string
  message: string
  url?: string
}): Promise<ShareTextResult> {
  const { title, message, url } = content
  // iOS and web append `url` themselves; don't send it twice.
  const extraUrl = url && !message.includes(url) ? url : undefined
  try {
    const result = await Share.share({
      title,
      message: Platform.OS === 'android' && extraUrl ? `${message}\n${extraUrl}` : message,
      ...(extraUrl ? { url: extraUrl } : null),
    })
    return result?.action === Share.dismissedAction ? 'cancelled' : 'shared'
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return 'cancelled'
    return (await copyToClipboard(url ?? message)) ? 'copied' : 'failed'
  }
}

/** Download a CSV export on web; hand it to the share sheet on iOS and Android. */
export async function exportCsv(title: string, csv: string): Promise<void> {
  const base = title.replace(/\.csv$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'export'
  const filename = `${base}.csv`

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    return
  }

  try {
    const [{ cacheDirectory, writeAsStringAsync }, Sharing] = await Promise.all([
      import('expo-file-system/legacy'),
      import('expo-sharing'),
    ])
    if (cacheDirectory && (await Sharing.isAvailableAsync())) {
      const slug = base.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'export'
      const uri = `${cacheDirectory}${slug}.csv`
      await writeAsStringAsync(uri, csv)
      await Sharing.shareAsync(uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: title,
      })
      return
    }
  } catch {
    // Fall back to sharing the text itself.
  }
  await Share.share({ title, message: csv })
}
