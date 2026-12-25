import { beforeEach, describe, expect, test, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())
const post = vi.hoisted(() => vi.fn())

vi.mock('../../../core/network/api-client.js', () => ({
  getSharedClient: () => ({ request, post }),
}))

const api = await import('../api/lxmusic-api.js')

beforeEach(() => {
  request.mockReset()
  post.mockReset()
})

function respond(data: unknown) {
  request.mockResolvedValue({ data })
}

describe('canonical discover endpoints', () => {
  test('fetchHotSearch hits the host aggregator and returns canonical terms', async () => {
    respond([{ keyword: '晴天', tag: 'hot' }])
    expect(await api.fetchHotSearch('tx')).toEqual([{ keyword: '晴天', tag: 'hot' }])
    expect(request).toHaveBeenCalledWith('/api/v1/discover/hotsearch', { method: 'GET', query: { source: 'tx' } })
  })

  test('searchSongs posts canonical search parameters', async () => {
    respond({ items: [{ key: '1', title: '晴天', artist: '周杰伦', album: '', durationSec: 269, cover: '', source: 'tx', sourceData: {}, raw: {} }], total: 1, hasMore: false })
    const page = await api.searchSongs({ keyword: ' 晴天 ', sourceId: 'tx', page: 2 })
    expect(page.items[0].title).toBe('晴天')
    expect(request).toHaveBeenCalledWith('/api/v1/discover/search', {
      method: 'POST',
      body: { keyword: '晴天', source_id: 'tx', type: 'song', page: 2 },
    })
  })

  test('songlist tags/sorts/list/search and detail pass through canonical payloads', async () => {
    respond({ hot: [{ id: 'h', name: '热门' }], tags: [{ id: 't', name: '华语' }] })
    expect(await api.fetchSonglistTags('tx')).toEqual({ hot: [{ id: 'h', name: '热门' }], tags: [{ id: 't', name: '华语' }] })
    respond([{ id: 's', name: '最热' }])
    expect(await api.fetchSonglistSorts('tx')).toEqual([{ id: 's', name: '最热' }])
    respond({ items: [{ id: '9', name: '歌单', cover: '', author: 'a', playCount: 10, total: 20, source: 'tx' }], total: 1, hasMore: true })
    const lists = await api.fetchSonglists({ sourceId: 'tx', tagId: 't', sortId: 's', page: 3 })
    expect(lists.items[0].name).toBe('歌单')
    expect(lists.hasMore).toBe(true)
    expect(request).toHaveBeenLastCalledWith('/api/v1/discover/songlist/list', {
      method: 'GET',
      query: { source_id: 'tx', sort_id: 's', tag_id: 't', page: 3 },
    })
    respond({ items: [], total: 0, hasMore: false })
    expect((await api.searchSonglists({ sourceId: 'tx', keyword: ' 流行 ' })).items).toEqual([])
    respond({ info: { id: '9', name: '歌单', cover: '', author: 'a', playCount: 0, total: 2, source: 'tx' }, songs: [], total: 2, hasMore: false })
    const detail = await api.fetchSonglistDetail({ sourceId: 'tx', id: '9' })
    expect(detail.info.id).toBe('9')
    expect(detail.total).toBe(2)
  })

  test('leaderboard boards/songs unwrap canonical pages', async () => {
    respond([{ id: 'b', name: '热歌榜', cover: '', source: 'tx' }])
    expect(await api.fetchLeaderboardBoards('tx')).toEqual([{ id: 'b', name: '热歌榜', cover: '', source: 'tx' }])
    respond({ items: [{ key: 'k', title: 't', artist: 'a', album: '', durationSec: 1, cover: '', source: 'tx', sourceData: {}, raw: {} }], total: 1, hasMore: false })
    const page = await api.fetchLeaderboardSongs({ sourceId: 'tx', boardId: 'b', page: 1 })
    expect(page.items).toHaveLength(1)
    expect(request).toHaveBeenLastCalledWith('/api/v1/discover/leaderboard/list', {
      method: 'GET',
      query: { source_id: 'tx', board_id: 'b', page: 1 },
    })
  })
})
