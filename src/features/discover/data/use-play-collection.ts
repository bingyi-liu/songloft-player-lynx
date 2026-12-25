import { useRef, useState } from '@lynx-js/react'
import { useTranslation } from 'react-i18next'

import { toast } from '../../../shared/ui/toast-store.js'
import { addSongsToLibrary, type DiscoverBoard, type DiscoverPlaylist, type DiscoverSong } from '../api/lxmusic-api.js'
import { useCastStore } from '../../player/store/cast-store.js'
import { usePlayerStore } from '../../player/store/index.js'
import {
  fetchAllBoardSongs,
  fetchAllPlaylistSongs,
  fetchBoardSongsPage,
  fetchPlaylistSongsPage,
} from './collection-songs.js'
import { playOnlineSongs } from './play-online.js'

export type CardPlayState = 'idle' | 'loading' | 'playing' | 'paused'

/**
 * Shared card play action. Starts playback with the first page immediately,
 * then appends the remaining pages in the background (guard: only while the
 * same queue is still active). Tapping the active card toggles playback.
 */
export function useDiscoverCollectionPlayer(fallbackSource: string) {
  const { t } = useTranslation()
  const [loadingKey, setLoadingKey] = useState('')
  const [activeKey, setActiveKey] = useState('')
  const activeFirst = useRef<{ title: string; artist: string } | null>(null)
  const busy = useRef(false)
  const isPlaying = usePlayerStore((s) => s.isPlaying)

  const isActive = (key: string): boolean => {
    if (!activeKey || activeKey !== key) return false
    const player = usePlayerStore.getState()
    const first = activeFirst.current
    if (!first) return false
    const same = (song: { title?: string; artist?: string } | undefined) =>
      song?.title === first.title && (song.artist ?? '') === first.artist
    return same(player.currentSong) || (player.playlist?.some(same) ?? false)
  }

  const cardState = (key: string): CardPlayState => {
    if (loadingKey === key) return 'loading'
    if (isActive(key)) return isPlaying ? 'playing' : 'paused'
    return 'idle'
  }

  const markActive = (key: string, firstSong: DiscoverSong | undefined) => {
    activeFirst.current = firstSong
      ? { title: firstSong.title, artist: firstSong.artist ?? '' }
      : null
    setActiveKey(key)
  }

  const startCollection = async (
    key: string,
    loadFirst: () => Promise<{ songs: DiscoverSong[]; hasMore: boolean }>,
    loadAll: () => Promise<DiscoverSong[]>,
    toggle: boolean,
  ) => {
    if (busy.current) return
    if (toggle && isActive(key)) {
      await usePlayerStore.getState().togglePlay()
      return
    }
    busy.current = true
    setLoadingKey(key)
    try {
      const first = await loadFirst()
      if (first.songs.length === 0) {
        toast.show(t('discover.empty'))
        return
      }
      if (useCastStore.getState().casting) {
        // Casting needs the full queue on the speaker in one request.
        const all = first.hasMore ? await loadAll() : first.songs
        await playOnlineSongs(all, 0)
        markActive(key, all[0])
        return
      }
      // Fast path: start with only the first song, then append the rest
      // (remaining first-page tracks first, then the other pages) in the background.
      await playOnlineSongs([first.songs[0]], 0, { replaceQueue: true })
      const startedId = usePlayerStore.getState().currentSong?.id ?? null
      markActive(key, first.songs[0])
      if (startedId == null) return
      const firstKeys = new Set(first.songs.map(song => song.key))
      const appendRest = async (batch: DiscoverSong[]) => {
        if (batch.length === 0) return
        const imported = await addSongsToLibrary(batch)
        if (imported.length === 0) return
        const now = usePlayerStore.getState()
        if (now.playlist.some(song => song.id === startedId)) {
          now.addToPlaylist(imported)
        }
      }
      void (async () => {
        try {
          // 1) Rest of the already-fetched first page.
          const restOfFirst = first.songs.slice(1)
          if (restOfFirst.length > 0) await appendRest(restOfFirst)
          // 2) Remaining pages in small chunks so the queue fills progressively.
          if (!first.hasMore) return
          const all = await loadAll()
          const rest = all.filter(song => !firstKeys.has(song.key))
          for (let i = 0; i < rest.length; i += 60) {
            await appendRest(rest.slice(i, i + 60))
          }
        } catch {
          // The first song already plays; a failed tail fill leaves what was appended.
        }
      })()
    } catch {
      toast.error(t('discover.playFailed'))
    } finally {
      busy.current = false
      setLoadingKey('')
    }
  }

  const playlistKey = (playlist: DiscoverPlaylist) => {
    const sourceId = playlist.source || fallbackSource
    return `playlist:${sourceId}:${playlist.id}`
  }
  const boardKey = (board: DiscoverBoard) => {
    const sourceId = board.source || fallbackSource
    return `board:${sourceId}:${board.id}`
  }

  return {
    cardState,
    togglePlaylist(playlist: DiscoverPlaylist) {
      const sourceId = playlist.source || fallbackSource
      const params = { sourceId, id: playlist.id, name: playlist.name, cover: playlist.cover }
      return startCollection(
        playlistKey(playlist),
        () => fetchPlaylistSongsPage(params, 1),
        () => fetchAllPlaylistSongs(params),
        true,
      )
    },
    toggleBoard(board: DiscoverBoard) {
      const sourceId = board.source || fallbackSource
      const params = { sourceId, boardId: board.id }
      return startCollection(
        boardKey(board),
        () => fetchBoardSongsPage(params, 1),
        () => fetchAllBoardSongs(params),
        true,
      )
    },
    toggleSongs(key: string, songs: DiscoverSong[], index = 0) {
      return (async () => {
        if (busy.current) return
        if (isActive(key)) {
          await usePlayerStore.getState().togglePlay()
          return
        }
        if (songs.length === 0) {
          toast.show(t('discover.empty'))
          return
        }
        busy.current = true
        setLoadingKey(key)
        try {
          await playOnlineSongs(songs, index)
          markActive(key, songs[0])
        } catch {
          toast.error(t('discover.playFailed'))
        } finally {
          busy.current = false
          setLoadingKey('')
        }
      })()
    },
  }
}
