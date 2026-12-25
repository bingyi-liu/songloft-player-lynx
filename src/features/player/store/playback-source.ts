import type { PlayMode } from '../domain/play-mode.js'

/**
 * Playback source adapter seam.
 *
 * The player store owns local audio playback. Remote sources (currently the
 * speaker cast session) register an adapter here instead of writing store
 * state directly:
 *
 *  - transport actions are forwarded to the active adapter;
 *  - mirrored state (speaker position/track) is applied through the store's
 *    `applySourceMirror` guard, which rejects stale writes once the source
 *    changes;
 *  - local audio event handlers ignore progress/state events while a remote
 *    source owns playback, so the two sources can never fight over
 *    `isPlaying` / `currentTime`.
 */
export type PlaybackSourceKind = 'local' | 'cast'

export interface RemotePlaybackSource {
  kind: Exclude<PlaybackSourceKind, 'local'>
  isActive(): boolean
  togglePlay(): Promise<void>
  next(): Promise<void>
  prev(): Promise<void>
  playIndex(index: number): Promise<void>
  seek(positionMs: number): Promise<void>
  setVolume(volume: number): Promise<void>
  setMode(mode: PlayMode): Promise<void>
  /** Stop the remote session without resuming local playback. */
  leaveForLocal(): Promise<void>
}

let registered: RemotePlaybackSource | null = null
let activeKind: PlaybackSourceKind = 'local'

export function registerPlaybackSource(source: RemotePlaybackSource | null): void {
  registered = source
}

export function getRemotePlaybackSource(): RemotePlaybackSource | null {
  return registered && registered.isActive() ? registered : null
}

export function setActivePlaybackSource(kind: PlaybackSourceKind): void {
  activeKind = kind
}

export function activePlaybackSource(): PlaybackSourceKind {
  return activeKind
}
