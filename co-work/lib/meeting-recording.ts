import { shareBlob } from '~/lib/platform/shareBlob'

/** Cloud recordings are composed on the SFU; captions are saved alongside locally. */
export async function downloadCaptionTranscript(lines: string[], meetingCode: string) {
  const body = lines.length > 0 ? lines.join('\n') : 'No captions captured during this recording.'
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
  try {
    await shareBlob(blob, `sheconomy-${meetingCode}-${Date.now()}.captions.txt`, 'text/plain')
  } catch {
    // The cloud recording is already saved; a missed caption export is not fatal.
  }
}
