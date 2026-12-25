import { useQuery } from '@tanstack/react-query'

import type { Song, SongListResponse } from '../../../models/song.js'
import { fetchDavSources, fetchDavSyncRoots } from '../api/dav-api.js'
import { useSongsInfiniteQuery } from './songs-query.js'

export const davQueryKeys = {
  sources: ['library', 'dav', 'sources'] as const,
  roots: ['library', 'dav', 'roots'] as const,
}

export function useDavSourcesQuery(enabled = true) {
  return useQuery({
    queryKey: davQueryKeys.sources,
    queryFn: fetchDavSources,
    enabled,
    staleTime: 60_000,
    retry: 1,
  })
}

export function useDavRootsQuery(enabled = true) {
  return useQuery({
    queryKey: davQueryKeys.roots,
    queryFn: fetchDavSyncRoots,
    enabled,
    staleTime: 30_000,
    retry: 1,
  })
}

/**
 * WebDAV songs. The backend has no `plugin_entry_path` filter (as of this
 * client), so remote songs are paged and filtered client-side by
 * `pluginEntryPath === 'dav'`; pages keep loading until a page yields a DAV song
 * or the remote list is exhausted (bounded in the page).
 */
export function flattenDavSongs(pages: readonly SongListResponse[] | undefined): Song[] {
  if (!pages) return []
  const seen = new Set<number>()
  const out: Song[] = []
  for (const page of pages) {
    for (const song of page.songs) {
      if (song.pluginEntryPath !== 'dav' || seen.has(song.id)) continue
      seen.add(song.id)
      out.push(song)
    }
  }
  return out
}

export function pageHasDavSong(page: SongListResponse | undefined): boolean {
  return !!page?.songs.some(song => song.pluginEntryPath === 'dav')
}

export function useDavSongsQuery(keyword: string) {
  const kw = keyword.trim()
  return useSongsInfiniteQuery({
    type: 'remote',
    ...(kw ? { keyword: kw } : {}),
  })
}
