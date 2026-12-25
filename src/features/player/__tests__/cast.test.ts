import { beforeEach, describe, expect, test, vi } from 'vitest'

import { parseSong, type Song } from '../../../models/song.js'

const api = vi.hoisted(() => ({
  startCast: vi.fn(),
  pauseCast: vi.fn(),
  resumeCast: vi.fn(),
  stopCast: vi.fn(),
  nextCast: vi.fn(),
  prevCast: vi.fn(),
  seekCast: vi.fn(),
  setCastMode: vi.fn(),
  fetchCastStatus: vi.fn(),
  setMiotVolume: vi.fn(),
  fetchCastTargets: vi.fn(),
  fetchActiveSpeakerPlayback: vi.fn(),
  fetchSpeakerQueue: vi.fn(),
}))

vi.mock('../api/cast-api.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/cast-api.js')>()
  return { ...actual, ...api }
})

const playerState = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
  setState: vi.fn(),
}))

vi.mock('../store/player-store.js', () => {
  const usePlayerStore = (selector?: (s: Record<string, unknown>) => unknown) =>
    selector ? selector(playerState.current) : playerState.current
  usePlayerStore.getState = () => playerState.current
  usePlayerStore.setState = (patch: Record<string, unknown>) => {
    playerState.setState(patch)
    playerState.current = { ...playerState.current, ...patch }
  }
  usePlayerStore.subscribe = () => () => {}
  return { usePlayerStore }
})

const castApi = await import('../api/cast-api.js')
const { useCastStore, resetCastStoreForTests } = await import('../store/cast-store.js')

function song(id: number, over: Record<string, unknown> = {}): Song {
  return parseSong({
    id,
    type: 'local',
    title: `Song ${id}`,
    artist: 'Artist',
    album: 'Album',
    duration: 200,
    cover_url: '/api/v1/songs/1/cover',
    ...over,
  })
}

function resetPlayer(songs: Song[], index = 0, mode = 'order') {
  playerState.setState.mockClear()
  playerState.current = {
    playlist: songs,
    currentIndex: index,
    currentSong: songs[index],
    isPlaying: false,
    currentTime: 30_000,
    duration: 200_000,
    playMode: mode,
    togglePlay: vi.fn(async () => {}),
    playPlaylist: vi.fn(async () => {}),
    playSong: vi.fn(async () => {}),
  }
}

function managerStatus(over: Record<string, unknown> = {}) {
  return {
    isCasting: true,
    state: 'playing',
    position: 12,
    duration: 200,
    current_index: 0,
    play_mode: 'order',
    songs: [],
    ...over,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  resetCastStoreForTests()
  api.pauseCast.mockResolvedValue(undefined)
  api.resumeCast.mockResolvedValue(undefined)
  api.stopCast.mockResolvedValue(undefined)
  api.nextCast.mockResolvedValue(undefined)
  api.prevCast.mockResolvedValue(undefined)
  api.seekCast.mockResolvedValue(undefined)
  api.setCastMode.mockResolvedValue(undefined)
  api.startCast.mockResolvedValue({ currentIndex: 0 })
  api.fetchCastStatus.mockResolvedValue(castApi.normalizeCastStatus(managerStatus()))
  api.setMiotVolume.mockResolvedValue(undefined)
})

describe('cast api normalizers', () => {
  test('toCastSong maps Song camelCase to the miot manager snake_case payload', () => {
    const payload = castApi.toCastSong(
      parseSong({
        id: 7,
        type: 'remote',
        title: '晴天',
        artist: '周杰伦',
        album: '叶惠美',
        duration: 269,
        cover_url: '/api/v1/songs/7/cover',
        lyric_url: '/api/v1/songs/7/lyric',
        plugin_entry_path: 'dav',
      }),
    )
    expect(payload).toMatchObject({
      id: 7,
      type: 'remote',
      title: '晴天',
      artist: '周杰伦',
      duration: 269,
      cover_url: '/api/v1/songs/7/cover',
      lyric_url: '/api/v1/songs/7/lyric',
      is_live: false,
    })
  })

  test('normalizeCastStatus maps miot manager status and computes isCasting', () => {
    const status = castApi.normalizeCastStatus(
      managerStatus({ current_index: 2, play_mode: 'random', isCasting: true, position: 42 }),
      { accountId: 'a1', deviceId: 'd1', name: '小爱音箱 Pro' },
    )
    expect(status.isCasting).toBe(true)
    expect(status.hardwareState).toBe('playing')
    expect(status.currentIndex).toBe(2)
    expect(status.mode).toBe('random')
    expect(status.position).toBe(42)
    expect(status.duration).toBe(200)
    expect(status.device).toEqual({ account_id: 'a1', device_id: 'd1', name: '小爱音箱 Pro' })

    const idle = castApi.normalizeCastStatus({ ...managerStatus({ isCasting: false, state: 'stopped' }) })
    expect(idle.isCasting).toBe(false)
    expect(idle.hardwareState).toBe('stopped')

    // Derived from the manager /player/status shape (no isCasting field).
    const derived = castApi.normalizeCastStatus({
      state: 'playing',
      playlist_name: '投送',
      current_song: { id: 1, title: 'Song 1' },
      position: 5,
      duration: 200,
      current_index: 0,
      play_mode: 'order',
    })
    expect(derived.isCasting).toBe(true)
    expect(derived.hardwareState).toBe('playing')
    const otherQueue = castApi.normalizeCastStatus({
      state: 'playing',
      playlist_name: '歌手: 周杰伦',
      current_song: { id: 1, title: 'Song 1' },
    })
    expect(otherQueue.isCasting).toBe(false)
  })

  test('normalizeCastTargets builds speaker and group targets with online state', () => {
    const targets = castApi.normalizeCastTargets(
      [{ account_id: 'a1', devices: [
        { device_id: 'd1', name: '小爱音箱 Pro', presence: 'online' },
        { device_id: 'd2', name: '书房音箱', presence: 'offline' },
      ] }],
      [
        { id: 'g1', name: '客厅组', members: [{ account_id: 'a1', device_id: 'd1' }] },
        { id: 'g2', name: '全屋组', members: [{ account_id: 'a1', device_id: 'd1' }, { account_id: 'a1', device_id: 'd2' }] },
      ],
    )
    const speakers = targets.filter(t => t.kind === 'speaker')
    expect(speakers.map(t => [t.name, t.online])).toEqual([['小爱音箱 Pro', true], ['书房音箱', false]])
    const groups = targets.filter(t => t.kind === 'group')
    expect(groups.map(t => [t.name, t.online, t.accountId, t.deviceId])).toEqual([
      ['客厅组', true, 'a1', 'd1'],
      ['全屋组', false, 'a1', 'd1'],
    ])
  })
})

describe('cast store', () => {
  const targetA = {
    key: 'speaker:a1:d1', kind: 'speaker' as const, accountId: 'a1', deviceId: 'd1',
    name: '小爱音箱 Pro', online: true, members: [{ accountId: 'a1', deviceId: 'd1' }],
  }
  const targetB = {
    key: 'speaker:a1:d2', kind: 'speaker' as const, accountId: 'a1', deviceId: 'd2',
    name: '书房音箱', online: true, members: [{ accountId: 'a1', deviceId: 'd2' }],
  }

  test('connect casts any Songloft queue (local + WebDAV/remote) and mirrors status', async () => {
    const songs = [song(1), song(2, { type: 'remote', plugin_entry_path: 'dav' })]
    resetPlayer(songs, 1, 'random')
    playerState.current.isPlaying = true
    api.startCast.mockResolvedValue({ currentIndex: 1 })
    await useCastStore.getState().connect(targetA)
    expect(api.startCast).toHaveBeenCalledWith(expect.objectContaining({
      songs,
      index: 1,
      playMode: 'random',
      accountId: 'a1',
      deviceId: 'd1',
      autoplay: true,
    }))
    const state = useCastStore.getState()
    expect(state.casting).toBe(true)
    expect(state.targetName).toBe('小爱音箱 Pro')
    expect(playerState.setState).toHaveBeenCalledWith(expect.objectContaining({
      currentSong: songs[1],
      isPlaying: true,
      playlist: songs,
      currentIndex: 1,
    }))
    resetCastStoreForTests()
  })

  test('empty queue is rejected', async () => {
    resetPlayer([], 0, 'order')
    playerState.current.currentSong = undefined
    await useCastStore.getState().connect(targetA)
    expect(api.startCast).not.toHaveBeenCalled()
    expect(useCastStore.getState().error).toBe('cast.noSong')
  })

  test('switching while idle loads the target paused and never starts playback', async () => {
    const songs = [song(1), song(2)]
    resetPlayer(songs, 0, 'order')
    playerState.current.isPlaying = false
    const togglePlay = vi.fn(async () => {})
    playerState.current.togglePlay = togglePlay
    api.startCast.mockResolvedValue({ currentIndex: 0 })
    await useCastStore.getState().connect(targetA)
    expect(api.startCast).toHaveBeenCalledWith(expect.objectContaining({
      accountId: 'a1',
      deviceId: 'd1',
      autoplay: false,
    }))
    expect(togglePlay).not.toHaveBeenCalled()
    expect(useCastStore.getState().casting).toBe(true)
    expect(useCastStore.getState().status?.hardwareState).toBe('paused')
    expect(playerState.setState).toHaveBeenCalledWith(expect.objectContaining({ isPlaying: false }))
    resetCastStoreForTests()
  })

  test('switching from a paused cast keeps the new target paused', async () => {
    resetPlayer([song(1)], 0, 'order')
    playerState.current.isPlaying = false
    await useCastStore.getState().connect(targetA)
    api.startCast.mockClear()
    api.pauseCast.mockClear()
    await useCastStore.getState().connect(targetB)
    expect(api.pauseCast).not.toHaveBeenCalled()
    expect(api.startCast).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'd2',
      autoplay: false,
    }))
    expect(useCastStore.getState().status?.hardwareState).toBe('paused')
    resetCastStoreForTests()
  })

  test('switching speaker pauses the current device before starting the new one', async () => {
    const order: string[] = []
    api.pauseCast.mockImplementation(async () => { order.push('pause') })
    api.startCast.mockImplementation(async () => { order.push('start'); return { currentIndex: 0 } })
    resetPlayer([song(1)], 0, 'order')
    playerState.current.isPlaying = true
    await useCastStore.getState().connect(targetA)
    order.length = 0
    api.startCast.mockClear()
    api.pauseCast.mockClear()
    await useCastStore.getState().connect(targetB)
    expect(order).toEqual(['pause', 'start'])
    expect(api.pauseCast).toHaveBeenCalledWith('a1', 'd1')
    expect(api.startCast).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a1', deviceId: 'd2' }))
    expect(useCastStore.getState().targetName).toBe('书房音箱')
    resetCastStoreForTests()
  })

  test('if pausing the old speaker fails the switch is aborted (no second speaker)', async () => {
    resetPlayer([song(1)], 0, 'order')
    playerState.current.isPlaying = true
    await useCastStore.getState().connect(targetA)
    api.startCast.mockClear()
    api.pauseCast.mockRejectedValueOnce(new Error('offline'))
    await useCastStore.getState().connect(targetB)
    expect(api.startCast).not.toHaveBeenCalled()
    expect(useCastStore.getState().targetName).toBe('小爱音箱 Pro')
    resetCastStoreForTests()
  })

  test('seeking during cast calls cast/seek with seconds and updates the mirror', async () => {
    resetPlayer([song(1)], 0, 'order')
    await useCastStore.getState().connect(targetA)
    api.fetchCastStatus.mockResolvedValue(
      castApi.normalizeCastStatus(managerStatus({ position: 42, duration: 200 })),
    )
    await useCastStore.getState().seek(42_000)
    expect(api.seekCast).toHaveBeenCalledWith('a1', 'd1', 42)
    expect(playerState.setState).toHaveBeenCalledWith(expect.objectContaining({ currentTime: 42_000 }))
    expect(useCastStore.getState().status?.position).toBe(42)
    resetCastStoreForTests()
  })

  test('next delegates to the speaker manager and re-syncs the current index', async () => {
    const songs = [song(1), song(2)]
    resetPlayer(songs, 0, 'order')
    await useCastStore.getState().connect(targetA)
    api.fetchCastStatus.mockResolvedValue(
      castApi.normalizeCastStatus(managerStatus({ current_index: 1 })),
    )
    await useCastStore.getState().next()
    expect(api.nextCast).toHaveBeenCalledWith('a1', 'd1')
    expect(useCastStore.getState().status?.currentIndex).toBe(1)
    resetCastStoreForTests()
  })

  test('switching to local is not undone by the external speaker mirror', async () => {
    resetPlayer([song(1)], 0, 'order')
    playerState.current.isPlaying = true
    await useCastStore.getState().connect(targetA)
    api.fetchCastStatus.mockResolvedValue(
      castApi.normalizeCastStatus(managerStatus({ position: 10, playlist_name: '投送', current_song: { id: 1, title: 'Song 1' } })),
    )
    await useCastStore.getState().syncStatus()
    await useCastStore.getState().connectLocal()
    expect(useCastStore.getState().casting).toBe(false)
    playerState.current.isPlaying = false

    // Old speaker session is still visible briefly after stop -> must stay local.
    api.fetchActiveSpeakerPlayback.mockResolvedValue({
      accountId: 'a1',
      deviceId: 'd1',
      name: '小爱音箱 Pro',
      status: castApi.normalizeCastStatus(managerStatus({
        playlist_name: '投送',
        current_song: { id: 1, title: 'Song 1' },
      })),
    })
    api.fetchSpeakerQueue.mockResolvedValue([
      { id: 1, type: 'local', title: 'Song 1', artist: 'Artist', album: 'Album', duration: 200 },
    ])
    await useCastStore.getState().syncExternal()
    expect(useCastStore.getState().casting).toBe(false)
    expect(useCastStore.getState().device).toBeNull()

    // A genuinely new speaker session (different song) can mirror again.
    api.fetchActiveSpeakerPlayback.mockResolvedValue({
      accountId: 'a1',
      deviceId: 'd1',
      name: '小爱音箱 Pro',
      status: castApi.normalizeCastStatus(managerStatus({
        playlist_name: '投送',
        current_song: { id: 2, title: 'Song 2' },
      })),
    })
    await useCastStore.getState().syncExternal()
    expect(useCastStore.getState().casting).toBe(true)
    expect(useCastStore.getState().targetName).toBe('小爱音箱 Pro')
    resetCastStoreForTests()
  })

  test('switching to local while paused does not start local playback', async () => {
    const songs = [song(1), song(2)]
    resetPlayer(songs, 0, 'order')
    await useCastStore.getState().connect(targetA)
    const playPlaylist = vi.fn(async () => {})
    playerState.current.playPlaylist = playPlaylist
    await useCastStore.getState().connectLocal()
    expect(useCastStore.getState().casting).toBe(false)
    expect(playPlaylist).not.toHaveBeenCalled()
    expect(playerState.setState).toHaveBeenCalledWith(expect.objectContaining({ isPlaying: false }))
    resetCastStoreForTests()
  })

  test('switching to local stops the cast and resumes local playback from the mirror position', async () => {
    const songs = [song(1), song(2)]
    resetPlayer(songs, 0, 'order')
    await useCastStore.getState().connect(targetA)
    api.fetchCastStatus.mockResolvedValue(
      castApi.normalizeCastStatus(managerStatus({ position: 42, current_index: 1 })),
    )
    await useCastStore.getState().syncStatus()
    const playPlaylist = vi.fn(async () => {})
    playerState.current.playPlaylist = playPlaylist
    api.stopCast.mockClear()
    await useCastStore.getState().connectLocal()
    expect(api.stopCast).toHaveBeenCalledWith('a1', 'd1')
    expect(useCastStore.getState().casting).toBe(false)
    expect(playPlaylist).toHaveBeenCalledWith(songs, 1, undefined, { initialPositionMs: 42_000 })
    resetCastStoreForTests()
  })
})
