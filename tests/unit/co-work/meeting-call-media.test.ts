import { describe, expect, it, vi } from 'vitest'

import {
  pauseMeetingCameraForBackground,
  restoreCameraAfterScreenShare,
  restoreMeetingMediaAfterForeground,
} from '~/co-work/lib/meeting-call-media'
import type { MediasoupRoom } from '~/co-work/lib/mediasoup/mediasoup-room'

function fakeRoom(local: {
  cameraEnabled: boolean
  cameraFacing?: 'user' | 'environment'
  cameraRawTrack?: { readyState: string } | null
  cameraTrack?: { readyState: string } | null
}) {
  const snapshot = {
    local: {
      cameraEnabled: local.cameraEnabled,
      cameraFacing: local.cameraFacing ?? 'user',
      cameraRawTrack: local.cameraRawTrack ?? null,
      cameraTrack: local.cameraTrack ?? null,
    },
  }
  return {
    snapshot,
    room: {
      getSnapshot: () => snapshot,
      pauseCameraCapture: vi.fn(async () => {
        snapshot.local.cameraEnabled = false
      }),
      setCameraEnabled: vi.fn(async (enabled: boolean) => {
        snapshot.local.cameraEnabled = enabled
      }),
    } as unknown as MediasoupRoom,
  }
}

describe('meeting call media camera restore', () => {
  it('pauses capture without asking the room to clear camera intent', async () => {
    const { room } = fakeRoom({ cameraEnabled: true })
    await pauseMeetingCameraForBackground(room)
    expect(room.pauseCameraCapture).toHaveBeenCalledTimes(1)
    expect(room.setCameraEnabled).not.toHaveBeenCalled()
  })

  it('restores camera after foreground when the user still wants video', async () => {
    const { room } = fakeRoom({ cameraEnabled: false })
    const result = await restoreMeetingMediaAfterForeground(room, 'meeting', {
      intendedCameraOn: true,
    })
    expect(result.cameraRestored).toBe(true)
    expect(room.setCameraEnabled).toHaveBeenCalledWith(true, { facingMode: 'user' })
  })

  it('restores camera after screen share when video was intended', async () => {
    const { room } = fakeRoom({
      cameraEnabled: false,
      cameraTrack: { readyState: 'ended' },
    })
    const result = await restoreCameraAfterScreenShare(room, 'meeting', {
      intendedCameraOn: true,
    })
    expect(result.cameraRestored).toBe(true)
    expect(room.setCameraEnabled).toHaveBeenCalledWith(true, { facingMode: 'user' })
  })

  it('leaves camera off after screen share when the user had video off', async () => {
    const { room } = fakeRoom({ cameraEnabled: false })
    const result = await restoreCameraAfterScreenShare(room, 'meeting', {
      intendedCameraOn: false,
    })
    expect(result.cameraRestored).toBe(false)
    expect(room.setCameraEnabled).not.toHaveBeenCalled()
  })
})
