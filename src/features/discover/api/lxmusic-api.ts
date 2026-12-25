/**
 * Discovery API (canonical host aggregator).
 *
 * The host backend owns lxmusic field-alias normalisation and exposes canonical
 * discovery models under `/api/v1/discover/*`. Clients no longer parse raw
 * lxmusic payloads; `LXMUSIC_ENTRY_PATH` is still used as the plugin owner when
 * importing online songs into the library.
 */
import { apiPrefix } from '../../../core/config/app-config.js'
import { getSharedClient } from '../../../core/network/api-client.js'
import { parseSongListResponse, type Song } from '../../../models/song.js'

export const LXMUSIC_ENTRY_PATH = 'lxmusic'

type Json = Record<string, unknown>

function isRecord(v: unknown): v is Json {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const DISCOVER_BASE = `${apiPrefix}/discover`

async function request<T>(path: string, options: {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
} = {}): Promise<T> {
  const res = await getSharedClient().request<T>(`${DISCOVER_BASE}${path}`, {
    method: options.method ?? 'GET',
    ...(options.query ? { query: options.query } : {}),
    ...(options.body !== undefined ? { body: options.body } : {}),
  })
  return res.data
}

export interface DiscoverSong {
  key: string
  title: string
  artist: string
  album: string
  durationSec: number
  cover: string
  source: string
  sourceData: Json
  raw: Json
}

export interface DiscoverPlaylist {
  id: string
  name: string
  cover: string
  author: string
  playCount: number
  total: number
  source: string
}

export interface DiscoverBoard {
  id: string
  name: string
  cover: string
  source: string
}

export interface DiscoverPage<T> {
  items: T[]
  total: number
  hasMore: boolean
}

export interface DiscoverPlaylistDetail {
  info: DiscoverPlaylist
  songs: DiscoverSong[]
  total: number
  hasMore: boolean
}

export interface DiscoverTag {
  id: string
  name: string
}

export interface DiscoverHotTerm {
  keyword: string
  tag: string
}

export async function fetchHotSearch(source?: string): Promise<DiscoverHotTerm[]> {
  const data = await request<DiscoverHotTerm[]>('/hotsearch', {
    query: source ? { source } : undefined,
  })
  return Array.isArray(data) ? data : []
}

export async function searchSongs(params: {
  keyword: string
  sourceId: string
  page?: number
  type?: string
}): Promise<DiscoverPage<DiscoverSong>> {
  const data = await request<DiscoverPage<DiscoverSong>>('/search', {
    method: 'POST',
    body: {
      keyword: params.keyword.trim(),
      source_id: params.sourceId,
      type: params.type ?? 'song',
      page: params.page ?? 1,
    },
  })
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total ?? 0),
    hasMore: data?.hasMore === true,
  }
}

export async function fetchSonglistTags(sourceId: string): Promise<{ hot: DiscoverTag[]; tags: DiscoverTag[] }> {
  const data = await request<{ hot?: DiscoverTag[]; tags?: DiscoverTag[] }>('/songlist/tags', {
    query: { source_id: sourceId },
  })
  return {
    hot: Array.isArray(data?.hot) ? data.hot : [],
    tags: Array.isArray(data?.tags) ? data.tags : [],
  }
}

export async function fetchSonglistSorts(sourceId: string): Promise<DiscoverTag[]> {
  const data = await request<DiscoverTag[]>('/songlist/sorts', {
    query: { source_id: sourceId },
  })
  return Array.isArray(data) ? data : []
}

export async function fetchSonglists(params: {
  sourceId: string
  sortId?: string
  tagId?: string
  page?: number
}): Promise<DiscoverPage<DiscoverPlaylist>> {
  const data = await request<DiscoverPage<DiscoverPlaylist>>('/songlist/list', {
    query: {
      source_id: params.sourceId,
      sort_id: params.sortId || '',
      tag_id: params.tagId || '',
      page: params.page ?? 1,
    },
  })
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total ?? 0),
    hasMore: data?.hasMore === true,
  }
}

export async function searchSonglists(params: {
  sourceId: string
  keyword: string
  page?: number
}): Promise<DiscoverPage<DiscoverPlaylist>> {
  const data = await request<DiscoverPage<DiscoverPlaylist>>('/songlist/search', {
    query: {
      source_id: params.sourceId,
      keyword: params.keyword.trim(),
      page: params.page ?? 1,
    },
  })
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total ?? 0),
    hasMore: data?.hasMore === true,
  }
}

export async function fetchSonglistDetail(params: {
  sourceId: string
  id: string
  page?: number
  name?: string
  cover?: string
}): Promise<DiscoverPlaylistDetail> {
  const data = await request<DiscoverPlaylistDetail>('/songlist/detail', {
    query: {
      source_id: params.sourceId,
      id: params.id,
      page: params.page ?? 1,
    },
  })
  const info = isRecord(data?.info) ? data.info as unknown as DiscoverPlaylist : {
    id: params.id,
    name: params.name || '歌单',
    cover: params.cover || '',
    author: '',
    playCount: 0,
    total: 0,
    source: params.sourceId,
  }
  return {
    info,
    songs: Array.isArray(data?.songs) ? data.songs : [],
    total: Number(data?.total ?? 0),
    hasMore: data?.hasMore === true,
  }
}

export async function fetchLeaderboardBoards(sourceId: string): Promise<DiscoverBoard[]> {
  const data = await request<DiscoverBoard[]>('/leaderboard/boards', {
    query: { source_id: sourceId },
  })
  return Array.isArray(data) ? data : []
}

export async function fetchLeaderboardSongs(params: {
  sourceId: string
  boardId: string
  page?: number
}): Promise<DiscoverPage<DiscoverSong>> {
  const data = await request<DiscoverPage<DiscoverSong>>('/leaderboard/list', {
    query: {
      source_id: params.sourceId,
      board_id: params.boardId,
      page: params.page ?? 1,
    },
  })
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total ?? 0),
    hasMore: data?.hasMore === true,
  }
}

/**
 * Import online songs into the Songloft library as plugin-sourced remote songs
 * (`plugin_entry_path=lxmusic`). Deduped by `lxmusic:<key>`.
 */
export async function addSongsToLibrary(songs: DiscoverSong[]): Promise<Song[]> {
  if (songs.length === 0) return []
  const payload = songs.map((s) => {
    const sourceData: Json = { ...(s.sourceData ?? {}) }
    if (!sourceData.platform && s.source) sourceData.platform = s.source
    if (!sourceData.quality) sourceData.quality = '320k'
    if (!isRecord(sourceData.songInfo)) sourceData.songInfo = { ...s.raw }
    return {
      title: s.title,
      artist: s.artist,
      album: s.album,
      cover_url: s.cover,
      duration: s.durationSec,
      plugin_entry_path: LXMUSIC_ENTRY_PATH,
      source_data: JSON.stringify(sourceData),
      dedup_key: `${LXMUSIC_ENTRY_PATH}:${s.key}`,
    }
  })
  const client = getSharedClient()
  const res = await client.post<unknown>(`${apiPrefix}/songs/remote`, payload)
  const parsed = parseSongListResponse(res.data)
  if (parsed.songs.length === 0) throw new Error('import returned no songs')
  return parsed.songs
}
