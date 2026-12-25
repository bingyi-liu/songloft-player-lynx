import { apiPrefix } from '../../../core/config/app-config.js'
import { getSharedClient } from '../../../core/network/api-client.js'
import type { Song } from '../../../models/song.js'
import type { PlayMode } from '../domain/play-mode.js'

/**
 * Unified speaker-cast APIs (miot plugin PlaylistManager).
 *
 * Casting no longer goes through the lxmusic cast session (which only accepted
 * lxmusic-source online songs and had no seek). Instead the miot plugin's own
 * speaker player manages a temporary queue (`label = 投送`):
 *
 *   POST /api/v1/jsplugin/miot/player/cast           start a Song[] queue
 *   GET  /api/v1/jsplugin/miot/player/cast/status    merged status + isCasting
 *   POST /api/v1/jsplugin/miot/player/cast/{pause,resume,stop,next,previous,seek,mode}
 *
 * Because every queue entry is a Songloft song id, local files, WebDAV/plugin
 * remote songs and lxmusic online songs all resolve through `/songs/{id}/play`
 * on the backend, and seeking re-pushes the stream from an offset.
 */
const MIOT_BASE = `${apiPrefix}/jsplugin/miot`

/** Temporary queue label used by the miot plugin for cast sessions. */
export const CAST_PLAYLIST_LABEL = '投送'

export class CastError extends Error {
  data: unknown
  constructor(message: string, data?: unknown) {
    super(message)
    this.name = 'CastError'
    this.data = data
  }
}

export interface CastDeviceRef {
  account_id: string
  device_id: string
  name?: string
  presence?: string
}

export interface CastTarget {
  key: string
  kind: 'speaker' | 'group'
  accountId: string
  deviceId: string
  name: string
  online: boolean
  members: Array<{ accountId: string; deviceId: string }>
}

export interface CastCurrentSongInfo {
  id?: number
  title?: string
  artist?: string
  cover_url?: string
  lyric_url?: string
}

export interface CastStatus {
  isCasting: boolean
  hardwareState: string
  position: number
  duration: number
  currentIndex: number
  queueVersion: number
  stopPending: boolean
  mode: string
  songs: Array<Record<string, unknown>>
  device?: CastDeviceRef
  currentSongInfo?: CastCurrentSongInfo
  playlistId?: number
  playlistName?: string
  songCount?: number
}

export interface ActiveSpeakerPlayback {
  accountId: string
  deviceId: string
  name: string
  status: CastStatus
}

type Json = Record<string, unknown>

function isRecord(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return ''
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return 0
}

/** Unwrap the miot plugin's `{success,data|error}` response shape. */
function unwrapMiot(payload: unknown): unknown {
  if (isRecord(payload) && 'success' in payload) {
    if (payload.success === false) {
      throw new CastError(str(payload.error) || 'cast request failed')
    }
    return payload.data
  }
  return payload
}

async function miotRequest<T>(
  path: string,
  options: Parameters<ReturnType<typeof getSharedClient>['request']>[1] = {},
): Promise<T> {
  const res = await getSharedClient().request<unknown>(`${MIOT_BASE}${path}`, options)
  return unwrapMiot(res.data) as T
}

/** Client Song (camelCase) → miot PlaylistManager song (snake_case). */
export function toCastSong(song: Song): Json {
  return {
    id: song.id,
    type: song.type,
    title: song.title,
    artist: song.artist ?? '',
    album: song.album ?? '',
    duration: song.duration ?? 0,
    file_path: song.filePath ?? '',
    url: song.url ?? '',
    cover_url: song.coverUrl ?? '',
    ...(song.lyricUrl ? { lyric_url: song.lyricUrl } : {}),
    file_size: song.fileSize ?? 0,
    format: song.format ?? '',
    bit_rate: song.bitRate ?? 0,
    sample_rate: song.sampleRate ?? 0,
    is_live: !!song.isLive,
    ...(song.bypassCache ? { bypass_cache: true } : {}),
  }
}

export async function startCast(params: {
  songs: Song[]
  index: number
  playMode: PlayMode
  accountId: string
  deviceId: string
  /** false loads the queue paused so switching an idle player never starts audio. */
  autoplay?: boolean
}): Promise<{ currentIndex?: number }> {
  const data = await miotRequest<unknown>('/player/cast', {
    method: 'POST',
    body: {
      account_id: params.accountId,
      device_id: params.deviceId,
      songs: params.songs.map(toCastSong),
      index: params.index,
      play_mode: params.playMode,
      autoplay: params.autoplay !== false,
    },
  })
  const obj = isRecord(data) ? data : {}
  return obj.current_index != null ? { currentIndex: num(obj.current_index) } : {}
}

export async function pauseCast(accountId: string, deviceId: string): Promise<void> {
  // /player/toggle pauses when playing; callers only invoke this while the old
  // device is reported playing (see cast-store.connect).
  await miotRequest('/player/toggle', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId },
  })
}

export async function resumeCast(accountId: string, deviceId: string): Promise<void> {
  // /player/toggle resumes a paused temp queue (or replays it when stopped).
  await miotRequest('/player/toggle', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId },
  })
}

export async function stopCast(accountId: string, deviceId: string): Promise<void> {
  await miotRequest('/player/stop', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId },
  })
}

export async function nextCast(accountId: string, deviceId: string): Promise<void> {
  await miotRequest('/player/next', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId },
  })
}

export async function prevCast(accountId: string, deviceId: string): Promise<void> {
  await miotRequest('/player/previous', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId },
  })
}

export async function seekCast(accountId: string, deviceId: string, positionSec: number): Promise<void> {
  await miotRequest('/player/seek', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId, position: positionSec },
  })
}

export async function setCastMode(accountId: string, deviceId: string, mode: PlayMode): Promise<void> {
  await miotRequest('/player/mode', {
    method: 'POST',
    body: { account_id: accountId, device_id: deviceId, play_mode: mode },
  })
}

export function normalizeCastStatus(
  data: unknown,
  ref?: { accountId: string; deviceId: string; name?: string },
): CastStatus {
  const obj = isRecord(data) ? data : {}
  const rawSongs = Array.isArray(obj.songs) ? obj.songs.filter(isRecord) : []
  const device: CastDeviceRef | undefined = ref
    ? {
        account_id: ref.accountId,
        device_id: ref.deviceId,
        ...(ref.name ? { name: ref.name } : {}),
      }
    : undefined
  const rawState = str(obj.state)
  const hardwareState =
    rawState === 'playing' || rawState === 'paused' || rawState === 'buffering'
      ? rawState
      : rawState === 'stopped'
        ? 'stopped'
        : 'idle'
  const rawCurrent = isRecord(obj.current_song) ? obj.current_song : null
  const currentSongInfo: CastCurrentSongInfo | undefined = rawCurrent
    ? {
        ...(num(rawCurrent.id) > 0 ? { id: num(rawCurrent.id) } : {}),
        ...(str(rawCurrent.title) ? { title: str(rawCurrent.title) } : {}),
        ...(str(rawCurrent.artist) ? { artist: str(rawCurrent.artist) } : {}),
        ...(str(rawCurrent.cover_url) ? { cover_url: str(rawCurrent.cover_url) } : {}),
        ...(str(rawCurrent.lyric_url) ? { lyric_url: str(rawCurrent.lyric_url) } : {}),
      }
    : undefined
  const hasCurrentSong = currentSongInfo != null && (currentSongInfo.id != null || !!currentSongInfo.title)
  const casting =
    obj.isCasting === true ||
    (obj.current_song != null &&
      str(obj.playlist_name) === CAST_PLAYLIST_LABEL &&
      (rawState === 'playing' || rawState === 'paused' || rawState === 'buffering'))
  const playlistId = num(obj.playlist_id)
  const playlistName = str(obj.playlist_name)
  const songCount = num(obj.song_count)
  return {
    isCasting: casting,
    hardwareState,
    position: num(obj.position),
    duration: num(obj.duration),
    currentIndex: Math.max(0, Math.round(num(obj.current_index ?? obj.currentIndex))),
    queueVersion: 0,
    stopPending: false,
    mode: str(obj.play_mode ?? obj.mode),
    songs: rawSongs,
    ...(device ? { device } : {}),
    ...(hasCurrentSong ? { currentSongInfo } : {}),
    ...(playlistId ? { playlistId } : {}),
    ...(playlistName ? { playlistName } : {}),
    ...(songCount > 0 ? { songCount } : {}),
  }
}

export async function fetchCastStatus(params: {
  accountId: string
  deviceId: string
  name?: string
}): Promise<CastStatus> {
  const data = await miotRequest<unknown>('/player/status', {
    method: 'GET',
    query: { account_id: params.accountId, device_id: params.deviceId },
  })
  return normalizeCastStatus(data, params)
}

export function normalizeCastTargets(devicesData: unknown, groupsData: unknown): CastTarget[] {
  const accounts = Array.isArray(devicesData) ? devicesData : []
  const onlineByKey = new Map<string, boolean>()
  const targets: CastTarget[] = []
  for (const account of accounts) {
    if (!isRecord(account)) continue
    const accountId = str(account.account_id)
    const list = Array.isArray(account.devices) ? account.devices : []
    for (const d of list) {
      if (!isRecord(d)) continue
      const deviceId = str(d.device_id) || str(d.deviceID) || str(d.id)
      if (!deviceId) continue
      const presence = str(d.presence).toLowerCase()
      const online = presence === '' || presence === 'online' || presence === '1' || presence === 'true' || presence === 'available'
      const name = str(d.name) || str(d.alias) || str(d.device_name) || '小爱音箱'
      const key = `${accountId}:${deviceId}`
      onlineByKey.set(key, online)
      targets.push({
        key: `speaker:${key}`,
        kind: 'speaker',
        accountId,
        deviceId,
        name,
        online,
        members: [{ accountId, deviceId }],
      })
    }
  }
  const rawGroups = Array.isArray(groupsData)
    ? groupsData
    : isRecord(groupsData) && Array.isArray(groupsData.list)
      ? groupsData.list
      : []
  for (const g of rawGroups) {
    if (!isRecord(g)) continue
    const id = str(g.id)
    const name = str(g.name)
    const rawMembers = Array.isArray(g.members) ? g.members : []
    const members = rawMembers
      .map((m) => {
        if (!isRecord(m)) return null
        const accountId = str(m.account_id)
        const deviceId = str(m.device_id) || str(m.deviceID)
        return accountId && deviceId ? { accountId, deviceId } : null
      })
      .filter((m): m is { accountId: string; deviceId: string } => m != null)
    if (!id || !name || members.length === 0) continue
    const online = members.every(m => onlineByKey.get(`${m.accountId}:${m.deviceId}`) === true)
    const primary = members[0]!
    targets.push({
      key: `group:${id}`,
      kind: 'group',
      accountId: primary.accountId,
      deviceId: primary.deviceId,
      name,
      online,
      members,
    })
  }
  return targets
}

export async function fetchCastTargets(): Promise<CastTarget[]> {
  const [devicesRes, groupsRes] = await Promise.all([
    getSharedClient().get<unknown>(`${MIOT_BASE}/mina/devices`),
    getSharedClient().get<unknown>(`${MIOT_BASE}/groups`).catch(() => ({ data: [] })),
  ])
  const devices = unwrapMiot(devicesRes.data)
  let groups: unknown = []
  try {
    groups = unwrapMiot(groupsRes.data)
  } catch {
    groups = []
  }
  return normalizeCastTargets(devices, groups)
}

/**
 * 当前有播放内容的任意音箱会话（语音点播/投送/普通歌单播放）。
 * 主程序用它把语音点播同步到播放页，再由 /player/* 控制。
 */
export async function fetchActiveSpeakerPlayback(): Promise<ActiveSpeakerPlayback | null> {
  const data = await miotRequest<unknown>('/player/active', { method: 'GET' })
  const obj = isRecord(data) ? data : {}
  const raw = Array.isArray(obj.active) ? obj.active.filter(isRecord) : []
  const candidates: ActiveSpeakerPlayback[] = []
  for (const item of raw) {
    const accountId = str(item.account_id)
    const deviceId = str(item.device_id)
    if (!accountId || !deviceId) continue
    const name = str(item.device_name)
    const status = normalizeCastStatus(
      { ...item, isCasting: true },
      { accountId, deviceId, ...(name ? { name } : {}) },
    )
    if (!status.currentSongInfo) continue
    candidates.push({
      accountId,
      deviceId,
      name,
      status: { ...status, isCasting: true },
    })
  }
  return candidates.find(c => c.status.hardwareState === 'playing') ?? candidates[0] ?? null
}

/** 读取某设备当前内存队列（语音点播的完整队列），返回原始 snake_case 歌曲数组。 */
export async function fetchSpeakerQueue(accountId: string, deviceId: string): Promise<unknown[]> {
  const data = await miotRequest<unknown>('/player/queue', {
    method: 'GET',
    query: { account_id: accountId, device_id: deviceId },
  })
  const obj = isRecord(data) ? data : {}
  return Array.isArray(obj.songs) ? obj.songs : []
}

/** Set the speaker volume through miot (0-100). */
export async function setMiotVolume(accountId: string, deviceId: string, volume: number): Promise<void> {
  await miotRequest('/mina/volume', {
    method: 'POST',
    body: {
      account_id: accountId,
      device_id: deviceId,
      volume: Math.round(volume),
    },
  })
}
