const player = {
  play() {},
  pause() {},
  stop() {},
  async seekTo(_seconds: number) {},
  currentTime: 0,
  duration: 0,
  addListener() {
    return { remove() {} }
  },
}

const status = { playing: false, currentTime: 0, duration: 0, didJustFinish: false }

export function useAudioPlayer(_uri?: string) {
  return player
}

export function useAudioPlayerStatus(_player?: unknown) {
  return status
}

export async function setAudioModeAsync(_mode?: unknown) {}
