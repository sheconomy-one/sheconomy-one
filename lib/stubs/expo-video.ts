const player = {
  play() {},
  pause() {},
  async replaceAsync(_source?: unknown) {},
  duration: 0,
  addListener() {
    return { remove() {} }
  },
}

export function useVideoPlayer(_source?: string | { uri: string; useCaching?: boolean }) {
  return player
}

export function VideoView() {
  return null
}
