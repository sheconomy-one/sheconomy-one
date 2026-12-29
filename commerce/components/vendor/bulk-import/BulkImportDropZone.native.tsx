import { useCallback, useState } from 'react'

import { Icons, Text, YStack } from '~/components/ui/chrome'
import { bulkImportFileFromUri } from '~/lib/listing/listing-bulk-import.utils'
import type { AppUiTokens } from '~/lib/theme/app-ui'

type BulkImportDropZoneProps = {
  ui: AppUiTokens
  onFile: (file: File) => void
  disabled?: boolean
}

export function BulkImportDropZone({ ui, onFile, disabled }: BulkImportDropZoneProps) {
  const [busy, setBusy] = useState(false)
  const [pickError, setPickError] = useState<string | null>(null)

  const pickFile = useCallback(async () => {
    if (disabled || busy) return
    setBusy(true)
    setPickError(null)
    try {
      const DocumentPicker = await import('expo-document-picker')
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'text/comma-separated-values',
          // Some Android file providers label CSV files with these types.
          'application/csv',
          'text/plain',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ],
        copyToCacheDirectory: true,
      })
      if (result.canceled) return
      const asset = result.assets[0]
      if (!asset?.uri) return
      const file = await bulkImportFileFromUri(
        asset.uri,
        asset.name || 'listings.csv',
        asset.mimeType,
      )
      onFile(file)
    } catch {
      setPickError('Could not open that file. Please try again.')
    } finally {
      setBusy(false)
    }
  }, [busy, disabled, onFile])

  return (
    <YStack
      borderWidth={2}
      borderStyle="dashed"
      borderColor={ui.borderSubtle}
      borderRadius={16}
      padding="$8"
      alignItems="center"
      gap="$2"
      backgroundColor={ui.surfaceMuted}
      opacity={disabled || busy ? 0.5 : 1}
      onPress={disabled || busy ? undefined : () => void pickFile()}
    >
      <Icons.Upload size={36} color={ui.textMuted} />
      <Text fontSize={14} fontWeight="600" color={ui.text}>
        {busy ? 'Opening files…' : 'Choose a CSV file'}
      </Text>
      <Text fontSize={12} color={ui.textMuted} textAlign="center">
        CSV works in the app · Excel files can be imported on the website · max 10 MB
      </Text>
      {pickError ? (
        <Text fontSize={12} color={ui.error} textAlign="center">
          {pickError}
        </Text>
      ) : null}
    </YStack>
  )
}
