import type { MeetingMediaMode } from '~/co-work/lib/meeting-media-controls'
import {
  shouldRestoreCameraAfterForeground,
  shouldRestoreCameraAfterScreenShare,
} from '~/co-work/lib/meeting-lifecycle'
import type { MediasoupRoom } from '~/co-work/lib/mediasoup/mediasoup-room'

/**
 * After app goes to true OS background (native only): pause local camera so
 * audio can keep running under OS background rules. Web keeps the camera on
 * across tab switches / in-app minimize (Co-Work).
 *
 * Pause capture without clearing camera intent — otherwise stopping a screen
 * share (which backgrounds the app) leaves video off.
 */
export async function pauseMeetingCameraForBackground(room: MediasoupRoom): Promise<void> {
  try {
    if (room.getSnapshot().local.cameraEnabled) {
      await room.pauseCameraCapture()
    }
  } catch {
    // Soft-fail — connection stays up; banner explains OS limits.
  }
}

/**
 * After app/tab foreground: keep mic as the user left it, restore camera only
 * when the OS paused it while the user still intended it on.
 */
export async function restoreMeetingMediaAfterForeground(
  room: MediasoupRoom,
  mediaMode: MeetingMediaMode,
  options?: { intendedCameraOn?: boolean },
): Promise<{ cameraRestored: boolean }> {
  const local = room.getSnapshot().local
  const cameraTrackEnded =
    local.cameraRawTrack?.readyState === 'ended' || local.cameraTrack?.readyState === 'ended'
  try {
    if (
      shouldRestoreCameraAfterForeground({
        intendedCameraOn: !!options?.intendedCameraOn || cameraTrackEnded,
        cameraEnabled: room.getSnapshot().local.cameraEnabled,
        mediaAllowsCamera: mediaMode !== 'audio',
      })
    ) {
      await room.setCameraEnabled(true, { facingMode: local.cameraFacing })
      return { cameraRestored: room.getSnapshot().local.cameraEnabled }
    }
  } catch {
    // Leave connection intact; UI surfaces OS-paused camera status.
  }
  return { cameraRestored: false }
}

/** After a local screen share ends, recapture camera when the user still wants video. */
export async function restoreCameraAfterScreenShare(
  room: MediasoupRoom,
  mediaMode: MeetingMediaMode,
  options?: { intendedCameraOn?: boolean },
): Promise<{ cameraRestored: boolean }> {
  if (
    !shouldRestoreCameraAfterScreenShare({
      intendedCameraOn: !!options?.intendedCameraOn,
      mediaAllowsCamera: mediaMode !== 'audio',
    })
  ) {
    return { cameraRestored: false }
  }
  return restoreMeetingMediaAfterForeground(room, mediaMode, {
    intendedCameraOn: true,
  })
}
