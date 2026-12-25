import {
  fetchLeaderboardSongs,
  fetchSonglistDetail,
  type DiscoverSong,
} from '../api/lxmusic-api.js'

const MAX_PAGES = 20
const BATCH = 4

function dedupe(songs: DiscoverSong[]): DiscoverSong[] {
  const seen = new Set<string>()
  const out: DiscoverSong[] = []
  for (const song of songs) {
    if (seen.has(song.key)) continue
    seen.add(song.key)
    out.push(song)
  }
  return out
}

function pageCount(total: number, firstPageSize: number): number {
  if (total > 0 && firstPageSize > 0) {
    return Math.min(MAX_PAGES, Math.max(1, Math.ceil(total / firstPageSize)))
  }
  return MAX_PAGES
}

async function fetchPages(
  first: { items: DiscoverSong[]; total: number; hasMore: boolean },
  loadPage: (page: number) => Promise<{ items: DiscoverSong[]; hasMore: boolean }>,
): Promise<DiscoverSong[]> {
  const all = [...first.items]
  if (!first.hasMore) return dedupe(all)
  const estimate = pageCount(first.total, first.items.length)
  let next = 2
  let more = true
  while (more && next <= estimate) {
    const batch: number[] = []
    for (let i = 0; i < BATCH && next <= estimate; i++) batch.push(next++)
    const pages = await Promise.all(batch.map(page =>
      loadPage(page).catch(() => ({ items: [] as DiscoverSong[], hasMore: false })),
    ))
    for (const page of pages) {
      all.push(...page.items)
      if (!page.hasMore) more = false
    }
  }
  return dedupe(all)
}

export interface PlaylistPageParams {
  sourceId: string
  id: string
  name?: string
  cover?: string
}

export async function fetchPlaylistSongsPage(
  params: PlaylistPageParams,
  page = 1,
): Promise<{ songs: DiscoverSong[]; total: number; hasMore: boolean }> {
  const detail = await fetchSonglistDetail({
    sourceId: params.sourceId,
    id: params.id,
    page,
    name: params.name,
    cover: params.cover,
  })
  return { songs: detail.songs, total: detail.total, hasMore: detail.hasMore }
}

export interface BoardPageParams {
  sourceId: string
  boardId: string
}

export async function fetchBoardSongsPage(
  params: BoardPageParams,
  page = 1,
): Promise<{ songs: DiscoverSong[]; total: number; hasMore: boolean }> {
  const result = await fetchLeaderboardSongs({
    sourceId: params.sourceId,
    boardId: params.boardId,
    page,
  })
  return { songs: result.items, total: result.total, hasMore: result.hasMore }
}

/** Fetch every page of an online playlist (capped) for card "play all". */
export async function fetchAllPlaylistSongs(params: PlaylistPageParams): Promise<DiscoverSong[]> {
  const first = await fetchPlaylistSongsPage(params, 1)
  return fetchPages(
    { items: first.songs, total: first.total, hasMore: first.hasMore },
    async (page) => {
      const next = await fetchPlaylistSongsPage(params, page)
      return { items: next.songs, hasMore: next.hasMore }
    },
  )
}

/** Fetch every page of a leaderboard chart (capped) for card "play all". */
export async function fetchAllBoardSongs(params: BoardPageParams): Promise<DiscoverSong[]> {
  const first = await fetchBoardSongsPage(params, 1)
  return fetchPages(
    { items: first.songs, total: first.total, hasMore: first.hasMore },
    async (page) => {
      const next = await fetchBoardSongsPage(params, page)
      return { items: next.songs, hasMore: next.hasMore }
    },
  )
}
