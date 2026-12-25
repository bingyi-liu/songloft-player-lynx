import { beforeEach, describe, expect, test, vi } from 'vitest'

const get = vi.hoisted(() => vi.fn())
const post = vi.hoisted(() => vi.fn())

vi.mock('../../../core/network/api-client.js', () => ({
  getSharedClient: () => ({ get, post }),
}))

const dav = await import('../api/dav-api.js')
const tabs = await import('../domain/library-tabs.js')
const queries = await import('../data/library-home-queries.js')
const { parseSong } = await import('../../../models/song.js')

beforeEach(() => {
  get.mockReset()
  post.mockReset()
})

describe('dav api', () => {
  test('normalizes list/roots aliases', () => {
    expect(dav.normalizeDavSources({ lists: [{ id: 'a', name: 'NAS', url: 'https://nas' }, { name: 'no id' }] }))
      .toEqual([{ id: 'a', name: 'NAS', url: 'https://nas', username: undefined }])
    expect(dav.normalizeDavSources([{ configId: 2, name: 'Box', address: 'https://box', username: 'u' }]))
      .toEqual([{ id: '2', name: 'Box', url: 'https://box', username: 'u' }])
    expect(dav.normalizeDavRoots({ roots: [{ configId: 'a', path: '/music', taskId: 't1', status: 'running' }] }))
      .toEqual([{ configId: 'a', path: '/music', taskId: 't1', status: 'running' }])
    expect(dav.normalizeDavRoots([{ id: 'b' }])).toEqual([{ configId: 'b', path: '/' }])
  })

  test('management calls hit the plugin endpoints', async () => {
    get.mockResolvedValueOnce({ data: [{ id: 'a', name: 'NAS', url: 'https://nas' }] })
    await expect(dav.fetchDavSources()).resolves.toEqual([{ id: 'a', name: 'NAS', url: 'https://nas', username: undefined }])
    expect(get).toHaveBeenCalledWith('/api/v1/jsplugin/dav/lists')

    post.mockResolvedValue({ data: {} })
    await dav.createDavSource({ name: ' NAS ', url: 'https://nas/', username: 'u', password: 'p' })
    expect(post).toHaveBeenCalledWith('/api/v1/jsplugin/dav/lists', {
      name: 'NAS',
      url: 'https://nas',
      username: 'u',
      password: 'p',
    })

    await dav.startDavSync('a', '/music')
    expect(post).toHaveBeenCalledWith('/api/v1/jsplugin/dav/sync-roots/a', { path: '/music' })
    await dav.runDavSync('a')
    expect(post).toHaveBeenCalledWith('/api/v1/jsplugin/dav/sync-roots/a/run')
  })
})

describe('library tabs', () => {
  test('tab param resolves with favorites fallback', () => {
    expect(tabs.resolveLibraryTab({ tab: 'dav' })).toBe('dav')
    expect(tabs.resolveLibraryTab({ tab: 'local' })).toBe('local')
    expect(tabs.resolveLibraryTab({ tab: 'nope' })).toBe('favorites')
    expect(tabs.resolveLibraryTab({})).toBe('favorites')
  })
})

describe('dav song filtering', () => {
  const song = (id: number, plugin: string) => parseSong({
    id,
    type: 'remote',
    title: `Song ${id}`,
    plugin_entry_path: plugin,
  })

  test('song model exposes pluginEntryPath only when present', () => {
    expect(song(1, 'dav').pluginEntryPath).toBe('dav')
    expect(parseSong({ id: 2, type: 'local', title: 'Local' }).pluginEntryPath).toBeUndefined()
  })

  test('flattenDavSongs keeps only dav songs, dedupes across pages', () => {
    const pages = [
      { songs: [song(1, 'dav'), song(2, 'lxmusic')], total: 3 },
      { songs: [song(1, 'dav'), song(3, 'dav')], total: 3 },
    ]
    expect(queries.flattenDavSongs(pages).map(s => s.id)).toEqual([1, 3])
    expect(queries.pageHasDavSong(pages[0])).toBe(true)
    expect(queries.pageHasDavSong({ songs: [song(2, 'lxmusic')], total: 1 })).toBe(false)
    expect(queries.flattenDavSongs(undefined)).toEqual([])
  })
})
