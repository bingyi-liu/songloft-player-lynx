import { useSyncExternalStore } from '@lynx-js/react'

import { safeParseSong, type Song } from '../../../models/song.js'
import { DOCKED_POSITION, measureAnchor, placePanel, type PanelPosition } from '../../../shared/ui/anchored-overlay.js'
import { useAuthStore } from '../../auth/store/index.js'
import {
  fetchActiveSpeakerPlayback,
  fetchCastStatus,
  fetchCastTargets,
  fetchSpeakerQueue,
  nextCast,
  pauseCast,
  prevCast,
  resumeCast,
  seekCast,
  setCastMode,
  setMiotVolume,
  startCast,
  stopCast,
  type CastDeviceRef,
  type CastStatus,
  type CastTarget,
} from '../api/cast-api.js'
import type { PlayMode } from '../domain/play-mode.js'
import { activePlaybackSource, registerPlaybackSource, setActivePlaybackSource } from './playback-source.js'
import { usePlayerStore } from './player-store.js'

type RawSong = Record<string, unknown>

const POLL_INTERVAL_MS = 3000
const PLAY_MODES: readonly PlayMode[] = ['order', 'loop', 'single', 'random', 'singlePlay']

let pollTimer: ReturnType<typeof setInterval> | null = null

/**
 * After the user explicitly chooses 本机, the speaker's old temp queue can stay
 * visible to /player/active for a few seconds while stop propagates. Remember
 * that session so syncExternal does not silently switch the UI back to the
 * speaker; it clears once the old session disappears or a different song plays.
 */
let externalMirrorBlock: { accountId: string; deviceId: string; songId?: number } | null = null
let castSongs: Song[] = []
let castIndex = 0

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function stopPolling(): void {
  if (pollTimer != null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function startPolling(): void {
  stopPolling()
  pollTimer = setInterval(() => { void useCastStore.getState().syncStatus() }, POLL_INTERVAL_MS)
}

function parseQueueSong(raw: unknown): Song | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const title = typeof obj.title === 'string' ? obj.title.trim() : ''
  if (!title) return null
  const parsed = safeParseSong(obj)
  if (parsed.success) return parsed.data
  const fallback = safeParseSong({
    id: Number(obj.id) || 0,
    type: typeof obj.type === 'string' ? obj.type : 'remote',
    title,
    artist: typeof obj.artist === 'string' ? obj.artist : '',
    album: typeof obj.album === 'string' ? obj.album : '',
    duration: Number(obj.duration) || 0,
    url: typeof obj.url === 'string' ? obj.url : '',
    cover_url: typeof obj.cover_url === 'string' ? obj.cover_url : '',
    lyric_url: typeof obj.lyric_url === 'string' ? obj.lyric_url : '',
  })
  return fallback.success ? fallback.data : null
}

function songFromStatus(status: CastStatus, durationSec?: number): Song | null {
  const info = status.currentSongInfo
  if (!info || (!info.title && !info.id)) return null
  return parseQueueSong({
    id: info.id ?? 0,
    type: 'remote',
    title: info.title ?? '',
    artist: info.artist ?? '',
    album: '',
    duration: durationSec ?? (status.duration || 0),
    ...(info.cover_url ? { cover_url: info.cover_url } : {}),
    ...(info.lyric_url ? { lyric_url: info.lyric_url } : {}),
  })
}

/** 用状态里的当前歌匹配队列下标，避免队列含当前歌但下标偏差时显示错歌。 */
function resolveMirrorIndex(songs: Song[], status: CastStatus | null, fallback: number): number {
  if (songs.length === 0) return 0
  const info = status?.currentSongInfo
  if (info) {
    if (info.id) {
      const byId = songs.findIndex(s => s.id === info.id)
      if (byId >= 0) return byId
    }
    if (info.title) {
      const byTitle = songs.findIndex(s =>
        s.title === info.title && (!info.artist || !s.artist || s.artist === info.artist))
      if (byTitle >= 0) return byTitle
    }
  }
  return Math.max(0, Math.min(status?.currentIndex ?? fallback, songs.length - 1))
}

function buildQueueSongs(rawQueue: unknown[], status: CastStatus): Song[] {
  const songs = rawQueue.map(parseQueueSong).filter((s): s is Song => s != null)
  const info = status.currentSongInfo
  if (info) {
    const matched = songs.some(s =>
      (info.id != null && s.id === info.id) ||
      (!!info.title && s.title === info.title && (!info.artist || !s.artist || s.artist === info.artist)))
    if (!matched) {
      const current = songFromStatus(status)
      if (current) songs.unshift(current)
    }
  }
  return songs
}

/** Mirror the cast session into the player store so every player surface shows it. */
function applyMirror(status: CastStatus | null): void {
  if (!useCastStore.getState().casting || castSongs.length === 0) return
  let index = Math.max(0, Math.min(status?.currentIndex ?? castIndex, castSongs.length - 1))
  const info = status?.currentSongInfo
  if (info && (info.id || info.title)) {
    const matched = info.id
      ? castSongs.findIndex(s => s.id === info.id)
      : -1
    const byTitle = matched >= 0
      ? matched
      : castSongs.findIndex(s =>
          s.title === info.title && (!info.artist || !s.artist || s.artist === info.artist))
    if (byTitle >= 0) index = byTitle
  }
  castIndex = index
  const song = castSongs[index]
  if (!song) return
  const state = status?.hardwareState ?? ''
  const playing = state === 'playing'
  const buffering = state === 'loading' || state === 'buffering' || state === 'switching'
  const durationSec = status?.duration && status.duration > 0 ? status.duration : (song.duration || 0)
  if (activePlaybackSource() !== 'cast') return
  usePlayerStore.setState({
    playlist: castSongs,
    currentIndex: index,
    currentSong: song,
    isPlaying: playing,
    isBuffering: buffering,
    currentTime: Math.round(Math.max(0, status?.position ?? 0) * 1000),
    duration: Math.round(durationSec * 1000),
  })
}

export interface CastStoreState {
  casting: boolean
  /** 当前会话是否来自外部（语音点播/音箱侧开始播放），而非主程序发起的投送。 */
  external: boolean
  device: CastDeviceRef | null
  targetName: string
  status: CastStatus | null
  targets: CastTarget[]
  targetsLoading: boolean
  targetsError: string
  pickerOpen: boolean
  pickerAnchorId: string
  pickerPosition: PanelPosition
  busy: boolean
  error: string
  openPicker(anchorId?: string): void
  closePicker(): void
  loadTargets(): Promise<void>
  connect(target: CastTarget): Promise<void>
  connectLocal(): Promise<void>
  /** Re-cast a new queue to the currently connected device. */
  castQueue(songs: Song[], index: number): Promise<void>
  toggle(): Promise<void>
  next(): Promise<void>
  prev(): Promise<void>
  playIndex(index: number): Promise<void>
  seek(positionMs: number): Promise<void>
  syncMode(mode: PlayMode): Promise<void>
  setVolume(volume: number): Promise<void>
  syncStatus(): Promise<void>
  /** 发现并镜像音箱侧（语音点播等）正在播放的会话。 */
  syncExternal(): Promise<void>
  leaveForLocal(): Promise<void>
}

let state: CastStoreState = {
  casting: false,
  external: false,
  device: null,
  targetName: '',
  status: null,
  targets: [],
  targetsLoading: false,
  targetsError: '',
  pickerOpen: false,
  pickerAnchorId: '',
  pickerPosition: DOCKED_POSITION,
  busy: false,
  error: '',

  openPicker(anchorId) {
    const open = (position: PanelPosition) => {
      update({ pickerOpen: true, pickerAnchorId: anchorId ?? '', pickerPosition: position, error: '' })
      void getState().loadTargets()
    }
    if (!anchorId) {
      open(DOCKED_POSITION)
      return
    }
    // Measure before opening so the dropdown paints once, under its trigger.
    measureAnchor(`#${anchorId}`, (res) => {
      open(res ? placePanel(res.anchor, res.viewport, 'bottom') : DOCKED_POSITION)
    })
  },
  closePicker() {
    if (getState().pickerOpen) update({ pickerOpen: false })
  },

  async loadTargets() {
    if (getState().targetsLoading) return
    update({ targetsLoading: true, targetsError: '' })
    try {
      const targets = await fetchCastTargets()
      update({ targets, targetsLoading: false })
    } catch (error) {
      update({ targetsLoading: false, targetsError: errorMessage(error) })
    }
  },

  async connect(target) {
    const current = getState()
    if (current.busy) return
    externalMirrorBlock = null
    const player = usePlayerStore.getState()
    const queue = player.playlist.length > 0 ? player.playlist : (player.currentSong ? [player.currentSong] : [])
    if (queue.length === 0) {
      update({ error: 'cast.noSong' })
      return
    }
    const index = player.currentIndex >= 0 && player.currentIndex < queue.length ? player.currentIndex : 0
    // Switching while something is playing keeps playing; switching while idle /
    // paused only moves the target and leaves playback paused.
    const shouldPlay = player.isPlaying
    const switching = current.casting && current.device != null
      && (current.device.account_id !== target.accountId || current.device.device_id !== target.deviceId)
    update({ busy: true, error: '' })
    try {
      // Rule: switching targets must silence the device that is playing now
      // before the new device starts — never let two speakers play at once.
      // pauseCast maps to /player/toggle (pause when playing), so only call it
      // while the old device is actually playing; a paused/idle target is
      // already silent and must not be toggled back into playback.
      if (switching && current.device && current.status?.hardwareState === 'playing') {
        await pauseCast(current.device.account_id, current.device.device_id)
      }
      if (!current.casting && player.isPlaying) {
        await usePlayerStore.getState().togglePlay()
      }
      castSongs = queue
      castIndex = index
      const started = await startCast({
        songs: queue,
        index,
        playMode: player.playMode,
        accountId: target.accountId,
        deviceId: target.deviceId,
        autoplay: shouldPlay,
      })
      const startIndex = started.currentIndex ?? index
      setActivePlaybackSource('cast')
      update({
        casting: true,
        external: false,
        device: { account_id: target.accountId, device_id: target.deviceId, name: target.name },
        targetName: target.name,
        pickerOpen: false,
        busy: false,
        error: '',
        status: {
          isCasting: true,
          hardwareState: shouldPlay ? 'playing' : 'paused',
          position: Number(player.currentTime / 1000) || 0,
          duration: Number(player.duration / 1000) || (queue[startIndex]?.duration ?? 0),
          currentIndex: startIndex,
          queueVersion: 0,
          stopPending: false,
          mode: player.playMode,
          songs: [],
        },
      })
      applyMirror(getState().status)
      startPolling()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async connectLocal() {
    const current = getState()
    if (current.busy) return
    update({ busy: true, error: '' })
    try {
      if (current.casting && current.device) {
        await stopCast(current.device.account_id, current.device.device_id)
      }
      const player = usePlayerStore.getState()
      const queue = player.playlist
      const index = player.currentIndex
      const positionMs = player.currentTime
      const wasPlaying = player.isPlaying || current.status?.hardwareState === 'playing'
      stopPolling()
      castSongs = []
      castIndex = 0
      setActivePlaybackSource('local')
      if (current.device) {
        externalMirrorBlock = {
          accountId: current.device.account_id,
          deviceId: current.device.device_id,
          ...(current.status?.currentSongInfo?.id != null ? { songId: current.status.currentSongInfo.id } : {}),
        }
      }
      update({ casting: false, external: false, device: null, targetName: '', status: null, pickerOpen: false, busy: false })
      if (queue.length > 0 && wasPlaying) {
        // Continue locally from the position the speaker reached.
        await usePlayerStore.getState().playPlaylist(queue, index, undefined, {
          initialPositionMs: Math.max(0, positionMs),
        })
      } else if (queue.length > 0) {
        // Paused / stopped cast: return to local without starting playback.
        usePlayerStore.setState({ isPlaying: false, isBuffering: false })
      }
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async castQueue(songs, index) {
    const current = getState()
    if (!current.casting || !current.device) return
    if (songs.length === 0) return
    const safeIndex = Math.max(0, Math.min(index, songs.length - 1))
    const mode = usePlayerStore.getState().playMode
    update({ busy: true, error: '' })
    try {
      await startCast({
        songs,
        index: safeIndex,
        playMode: mode,
        accountId: current.device.account_id,
        deviceId: current.device.device_id,
      })
      castSongs = songs
      castIndex = safeIndex
      update({ busy: false, external: false })
      await getState().syncStatus()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
      throw error
    }
  },

  async toggle() {
    const current = getState()
    if (!current.casting || !current.device || current.busy) return
    const hardware = current.status?.hardwareState ?? ''
    update({ busy: true, error: '' })
    try {
      if (hardware === 'playing') {
        await pauseCast(current.device.account_id, current.device.device_id)
      } else {
        await resumeCast(current.device.account_id, current.device.device_id)
      }
      update({ busy: false })
      await getState().syncStatus()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async next() {
    const current = getState()
    if (!current.casting || !current.device || current.busy) return
    update({ busy: true, error: '' })
    try {
      await nextCast(current.device.account_id, current.device.device_id)
      update({ busy: false })
      await getState().syncStatus()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async prev() {
    const current = getState()
    if (!current.casting || !current.device || current.busy) return
    update({ busy: true, error: '' })
    try {
      await prevCast(current.device.account_id, current.device.device_id)
      update({ busy: false })
      await getState().syncStatus()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async playIndex(index) {
    const current = getState()
    if (!current.casting || !current.device || current.busy) return
    if (index < 0 || index >= castSongs.length) return
    update({ busy: true, error: '' })
    try {
      await startCast({
        songs: castSongs,
        index,
        playMode: usePlayerStore.getState().playMode,
        accountId: current.device.account_id,
        deviceId: current.device.device_id,
      })
      castIndex = index
      update({ busy: false, external: false })
      await getState().syncStatus()
    } catch (error) {
      update({ busy: false, error: errorMessage(error) })
    }
  },

  async seek(positionMs) {
    const current = getState()
    if (!current.casting || !current.device || current.busy) return
    const positionSec = Math.max(0, Math.round(positionMs / 1000))
    const status = current.status
    update({
      status: status ? { ...status, position: positionSec } : status,
      error: '',
    })
    usePlayerStore.setState({ currentTime: positionSec * 1000 })
    try {
      await seekCast(current.device.account_id, current.device.device_id, positionSec)
      await getState().syncStatus()
    } catch (error) {
      update({ error: errorMessage(error) })
    }
  },

  async syncMode(mode) {
    const current = getState()
    if (!current.casting || !current.device) return
    try {
      await setCastMode(current.device.account_id, current.device.device_id, mode)
    } catch (error) {
      update({ error: errorMessage(error) })
    }
  },

  async setVolume(volume) {
    const current = getState()
    if (!current.casting || !current.device) return
    try {
      await setMiotVolume(current.device.account_id, current.device.device_id, volume)
    } catch (error) {
      update({ error: errorMessage(error) })
    }
  },

  async syncStatus() {
    const current = getState()
    if (!current.casting || !current.device) return
    try {
      const status = await fetchCastStatus({
        accountId: current.device.account_id,
        deviceId: current.device.device_id,
        name: current.targetName,
      })
      if (!getState().casting) return
      const live = getState()
      // 外部会话即使 stopped 也保留当前歌曲与队列：播放条持续悬浮，
      // 用户可在首页/插件首页直接点播放从停止位置重新起播。
      const stillActive = live.external
        ? status.currentSongInfo != null
        : status.isCasting
      if (!stillActive) {
        stopPolling()
        castSongs = []
        castIndex = 0
        setActivePlaybackSource('local')
        update({ casting: false, external: false, device: null, targetName: '', status: null })
        if (live.external) {
          usePlayerStore.setState({
            playlist: [],
            currentIndex: -1,
            currentSong: undefined,
            isPlaying: false,
            isBuffering: false,
            currentTime: 0,
            duration: 0,
          })
        } else {
          usePlayerStore.setState({ isPlaying: false, isBuffering: false })
        }
        return
      }
      if (live.external && live.device && status.currentSongInfo) {
        const info = status.currentSongInfo
        const found = castSongs.some(s =>
          (info.id != null && s.id === info.id) ||
          (!!info.title && s.title === info.title && (!info.artist || !s.artist || s.artist === info.artist)))
        if (!found) {
          const accountId = live.device.account_id
          const deviceId = live.device.device_id
          void fetchSpeakerQueue(accountId, deviceId).then(raw => {
            const now = getState()
            if (!now.casting || !now.external || now.device?.account_id !== accountId || now.device?.device_id !== deviceId) return
            const latest = now.status ?? status
            const songs = buildQueueSongs(raw, latest)
            if (songs.length === 0) return
            castSongs = songs
            castIndex = resolveMirrorIndex(songs, latest, getState().status?.currentIndex ?? 0)
            applyMirror(latest)
          }).catch(() => {})
        }
      }
      const mode = status.mode as PlayMode
      if (PLAY_MODES.includes(mode) && mode !== usePlayerStore.getState().playMode) {
        usePlayerStore.setState({ playMode: mode })
      }
      update({
        status,
        ...(current.device ? { device: current.device } : {}),
        ...(status.device?.name ? { targetName: status.device.name } : {}),
      })
      applyMirror(status)
    } catch {
      // Transient poll failure: keep the current mirror; next tick retries.
    }
  },

  async syncExternal() {
    const current = getState()
    if (current.casting || current.busy) return
    // 本地正在播放时不抢占播放页；暂停/空闲时允许镜像音箱侧会话。
    if (usePlayerStore.getState().isPlaying) return
    const active = await fetchActiveSpeakerPlayback()
    if (!active) {
      externalMirrorBlock = null
      return
    }
    if (externalMirrorBlock) {
      const block = externalMirrorBlock
      const sameDevice = active.accountId === block.accountId && active.deviceId === block.deviceId
      const activeSongId = active.status.currentSongInfo?.id
      const sameSession = sameDevice
        && (block.songId == null || activeSongId == null || activeSongId === block.songId)
      if (sameSession) return
      externalMirrorBlock = null
    }
    if (getState().casting || usePlayerStore.getState().isPlaying) return
    let rawQueue: unknown[] = []
    try {
      rawQueue = await fetchSpeakerQueue(active.accountId, active.deviceId)
    } catch {
      rawQueue = []
    }
    if (getState().casting || usePlayerStore.getState().isPlaying) return
    const songs = buildQueueSongs(rawQueue, active.status)
    if (songs.length === 0) return
    castSongs = songs
    castIndex = resolveMirrorIndex(songs, active.status, active.status.currentIndex)
    setActivePlaybackSource('cast')
    const name = active.name || active.status.device?.name || ''
    update({
      casting: true,
      external: true,
      device: { account_id: active.accountId, device_id: active.deviceId, ...(name ? { name } : {}) },
      targetName: name,
      status: active.status,
      busy: false,
      error: '',
      pickerOpen: false,
    })
    const mode = active.status.mode as PlayMode
    if (PLAY_MODES.includes(mode)) usePlayerStore.setState({ playMode: mode })
    applyMirror(active.status)
    startPolling()
  },

  async leaveForLocal() {
    const current = getState()
    if (!current.casting) return
    stopPolling()
    try {
      if (current.device) {
        await stopCast(current.device.account_id, current.device.device_id)
      }
    } catch {
      // Best effort — the caller is about to start local playback regardless.
    }
    if (current.device) {
      externalMirrorBlock = {
        accountId: current.device.account_id,
        deviceId: current.device.device_id,
        ...(current.status?.currentSongInfo?.id != null ? { songId: current.status.currentSongInfo.id } : {}),
      }
    }
    castSongs = []
    castIndex = 0
    setActivePlaybackSource('local')
    update({ casting: false, external: false, device: null, targetName: '', status: null })
  },
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function getState(): CastStoreState {
  return state
}

function update(partial: Partial<CastStoreState>): void {
  state = { ...state, ...partial }
  listeners.forEach(listener => listener())
}

function useCastStoreImpl<T>(selector: (s: CastStoreState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state))
}

export const useCastStore = Object.assign(useCastStoreImpl, { getState })

registerPlaybackSource({
  kind: 'cast',
  isActive: () => useCastStore.getState().casting,
  togglePlay: () => useCastStore.getState().toggle(),
  next: () => useCastStore.getState().next(),
  prev: () => useCastStore.getState().prev(),
  playIndex: (index) => useCastStore.getState().playIndex(index),
  seek: (positionMs) => useCastStore.getState().seek(positionMs),
  setVolume: (volume) => useCastStore.getState().setVolume(volume),
  setMode: (mode) => useCastStore.getState().syncMode(mode),
  leaveForLocal: () => useCastStore.getState().leaveForLocal(),
})

/** Test hook: clear in-flight session state, polling and mirror snapshots. */
export function resetCastStoreForTests(): void {
  stopPolling()
  externalMirrorBlock = null
  castSongs = []
  castIndex = 0
  setActivePlaybackSource('local')
  update({
    casting: false,
    external: false,
    device: null,
    targetName: '',
    status: null,
    targets: [],
    targetsLoading: false,
    targetsError: '',
    pickerOpen: false,
    pickerAnchorId: '',
    pickerPosition: DOCKED_POSITION,
    busy: false,
    error: '',
  })
}



let speakerMirrorTimer: ReturnType<typeof setInterval> | null = null
let speakerMirrorKick: ReturnType<typeof setTimeout> | null = null

/**
 * 监听音箱侧播放（语音点播/音箱按钮等），同步到 Songloft 播放页。
 * 主程序 App 启动时调用；未登录/插件不可用时静默跳过。
 */
export function startSpeakerMirror(): () => void {
  const tick = () => {
    if (useAuthStore.getState().status !== 'authenticated') return
    void useCastStore.getState().syncExternal().catch(() => {})
  }
  if (speakerMirrorTimer != null) clearInterval(speakerMirrorTimer)
  if (speakerMirrorKick != null) clearTimeout(speakerMirrorKick)
  speakerMirrorKick = setTimeout(tick, 1200)
  speakerMirrorTimer = setInterval(tick, 3500)
  return () => {
    if (speakerMirrorTimer != null) clearInterval(speakerMirrorTimer)
    if (speakerMirrorKick != null) clearTimeout(speakerMirrorKick)
    speakerMirrorTimer = null
    speakerMirrorKick = null
  }
}
