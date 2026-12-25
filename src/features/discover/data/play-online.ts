import { useCastStore } from '../../player/store/cast-store.js'
import { usePlayerStore } from '../../player/store/index.js'
import { addSongsToLibrary, type DiscoverSong } from '../api/lxmusic-api.js'

/**
 * Play an online (lxmusic) queue in the main player.
 *
 * Online songs are first materialised as Songloft remote songs via
 * `POST /api/v1/songs/remote` with `plugin_entry_path: 'lxmusic'` + the
 * plugin's `source_data`; the backend then resolves the stream URL through the
 * plugin's URL resolver like any other plugin-sourced remote song (and caches
 * it). `pluginOwner: 'lxmusic'` marks the queue as plugin-owned playback.
 */
export async function playOnlineSongs(
  songs: DiscoverSong[],
  startIndex = 0,
  options?: { replaceQueue?: boolean },
): Promise<void> {
  if (songs.length === 0) return
  const imported = await addSongsToLibrary(songs)
  if (imported.length === 0) throw new Error('import returned no songs')
  const index = Math.max(0, Math.min(startIndex, imported.length - 1))
  // While a speaker cast session owns playback, a new tap re-casts this queue
  // to the same device instead of starting local audio.
  if (useCastStore.getState().casting) {
    await useCastStore.getState().castQueue(imported, index)
    return
  }
  const queue = imported.length > 1 || options?.replaceQueue ? imported : undefined
  await usePlayerStore.getState().playSong(imported[index]!, queue, { pluginOwner: 'lxmusic' })
}
