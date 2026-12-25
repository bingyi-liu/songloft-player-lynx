import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query'

import {
  fetchHotSearch,
  fetchLeaderboardBoards,
  fetchLeaderboardSongs,
  fetchSonglistDetail,
  fetchSonglistSorts,
  fetchSonglistTags,
  fetchSonglists,
  searchSonglists,
  searchSongs,
} from '../api/lxmusic-api.js'

const FIVE_MINUTES = 5 * 60 * 1000

export const discoverKeys = {
  hotSearch: (source: string) => ['discover', 'hotSearch', source] as const,
  searchSongs: (source: string, keyword: string) => ['discover', 'search', 'songs', source, keyword] as const,
  songlistTags: (source: string) => ['discover', 'songlist', 'tags', source] as const,
  songlistSorts: (source: string) => ['discover', 'songlist', 'sorts', source] as const,
  hotSonglists: (source: string) => ['discover', 'songlist', 'hot', source] as const,
  songlists: (source: string, sortId: string, tagId: string) =>
    ['discover', 'songlist', 'list', source, sortId, tagId] as const,
  searchSonglists: (source: string, keyword: string) =>
    ['discover', 'songlist', 'search', source, keyword] as const,
  playlistDetail: (source: string, id: string) =>
    ['discover', 'songlist', 'detail', source, id] as const,
  boards: (source: string) => ['discover', 'leaderboard', 'boards', source] as const,
  boardSongs: (source: string, boardId: string) =>
    ['discover', 'leaderboard', 'songs', source, boardId] as const,
  boardPreview: (source: string, boardId: string) =>
    ['discover', 'leaderboard', 'preview', source, boardId] as const,
}

/** First page (30 playlists) of the songlist square for a platform. */
export function useHotPlaylists(source: string) {
  return useQuery({
    queryKey: discoverKeys.hotSonglists(source),
    queryFn: () => fetchSonglists({ sourceId: source, page: 1 }),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useInfiniteSonglists(source: string, sortId: string, tagId: string, keyword: string) {
  const trimmed = keyword.trim()
  return useInfiniteQuery({
    // A separate infinite-query key: sharing a key with the single-page
    // `useHotPlaylists` query would cache a bare DiscoverPage where
    // useInfiniteQuery expects `{ pages }` and crash the all-playlists page.
    queryKey: trimmed
      ? [...discoverKeys.searchSonglists(source, trimmed), 'infinite'] as const
      : discoverKeys.songlists(source, sortId, tagId),
    queryFn: ({ pageParam }) => trimmed
      ? searchSonglists({ sourceId: source, keyword: trimmed, page: pageParam })
      : fetchSonglists({ sourceId: source, sortId, tagId, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useSonglistTags(source: string) {
  return useQuery({
    queryKey: discoverKeys.songlistTags(source),
    queryFn: () => fetchSonglistTags(source),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useSonglistSorts(source: string) {
  return useQuery({
    queryKey: discoverKeys.songlistSorts(source),
    queryFn: () => fetchSonglistSorts(source),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function usePlaylistDetail(source: string, id: string, name?: string, cover?: string) {
  return useInfiniteQuery({
    queryKey: discoverKeys.playlistDetail(source, id),
    queryFn: ({ pageParam }) => fetchSonglistDetail({
      sourceId: source,
      id,
      page: pageParam,
      name,
      cover,
    }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useLeaderboardBoards(source: string) {
  return useQuery({
    queryKey: discoverKeys.boards(source),
    queryFn: () => fetchLeaderboardBoards(source),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useInfiniteBoardSongs(source: string, boardId: string, enabled = true) {
  return useInfiniteQuery({
    enabled: enabled && !!boardId,
    queryKey: discoverKeys.boardSongs(source, boardId),
    queryFn: ({ pageParam }) => fetchLeaderboardSongs({
      sourceId: source,
      boardId,
      page: pageParam,
    }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useHotSearch(source: string) {
  return useQuery({
    queryKey: discoverKeys.hotSearch(source),
    queryFn: () => fetchHotSearch(source),
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function useSongSearch(source: string, keyword: string, enabled = true) {
  const trimmed = keyword.trim()
  return useQuery({
    queryKey: discoverKeys.searchSongs(source, trimmed),
    queryFn: () => searchSongs({ keyword: trimmed, sourceId: source, page: 1 }),
    enabled: enabled && trimmed.length > 0,
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

export function usePlaylistSearch(source: string, keyword: string, enabled = true) {
  const trimmed = keyword.trim()
  return useQuery({
    queryKey: discoverKeys.searchSonglists(source, trimmed),
    queryFn: () => searchSonglists({ sourceId: source, keyword: trimmed, page: 1 }),
    enabled: enabled && trimmed.length > 0,
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
}

/** Top songs preview for the home chart cards (first page, rendered as 3 lines). */
export function useBoardPreviews(source: string, boards: ReadonlyArray<{ id: string }>) {
  return useQueries({
    queries: boards.slice(0, 6).map((board) => ({
      queryKey: discoverKeys.boardPreview(source, board.id),
      queryFn: () => fetchLeaderboardSongs({ sourceId: source, boardId: board.id, page: 1 }),
      enabled: !!board.id,
      staleTime: FIVE_MINUTES,
      retry: 1,
    })),
  })
}


export const DISCOVER_KIDS_CATEGORIES = [
  { key: 'zh', titleKey: 'discover.kidsChinese', keyword: '中文儿歌' },
  { key: 'en', titleKey: 'discover.kidsEnglish', keyword: '英文儿歌' },
  { key: 'story', titleKey: 'discover.kidsStories', keyword: '儿童故事' },
] as const

/** Hot playlists for each kids category (search-backed songlists, one per tab). */
export function useDiscoverKidsPlaylists(source: string, enabled = true) {
  return useQueries({
    queries: DISCOVER_KIDS_CATEGORIES.map(cat => ({
      queryKey: ['discover', 'kids', 'playlists', source, cat.key] as const,
      queryFn: () => searchSonglists({ sourceId: source, keyword: cat.keyword, page: 1 }),
      enabled,
      staleTime: FIVE_MINUTES,
      retry: 1,
    })),
  })
}
