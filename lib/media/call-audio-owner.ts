let callAudioOwned = false

export function setCallAudioOwned(owned: boolean) {
  callAudioOwned = owned
}

/** True while a meeting or call owns the device audio session. */
export function isCallAudioOwned(): boolean {
  return callAudioOwned
}
