import { useEffect, useMemo, useState } from '@lynx-js/react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Input } from '@lynx-js/lynx-ui-input'

import { favoritePlaylistId } from '../../../core/config/constants.js'
import { buildCoverUrl } from '../../../core/network/url-helper.js'
import type { Song } from '../../../models/song.js'
import type { Playlist } from '../../../models/playlist.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { toast } from '../../../shared/ui/toast-store.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import {
  readLibrarySort,
  writeLibrarySort,
} from '../data/library-sort-prefs.js'
import {
  DEFAULT_LIBRARY_SORT_ID,
  defaultLibrarySortOrder,
  type LibrarySortId,
  type SortOrder,
} from '../domain/library-sort.js'
import {
  LIBRARY_TABS,
  resolveLibraryTab,
  type LibraryTab,
} from '../domain/library-tabs.js'
import { setLastLibrarySearch } from '../data/last-library-search.js'
import { useDebounce } from '../data/use-debounce.js'
import { flattenSongs } from '../data/pagination.js'
import {
  davQueryKeys,
  flattenDavSongs,
  pageHasDavSong,
  useDavRootsQuery,
  useDavSongsQuery,
  useDavSourcesQuery,
} from '../data/library-home-queries.js'
import { createDavSource, DAV_ENTRY_PATH, runDavSync, startDavSync, type DavSource } from '../api/dav-api.js'
import { getPlaylistApi } from '../../playlist/api/index.js'
import {
  usePlaylistSongsInfiniteQuery,
  usePlaylistsInfiniteQuery,
} from '../../playlist/data/playlist-query.js'
import { flattenPlaylists } from '../../playlist/data/pagination.js'
import { usePlayerStore } from '../../player/store/index.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { LibraryListPanel } from '../widgets/LibraryListPanel.js'
import { LibraryStateMessage } from '../widgets/LibraryStateMessage.js'
import { FlatSongsView } from '../widgets/FlatSongsView.js'
import { LibraryViewportProvider } from './library-viewport.js'
import './LibraryPage.css'
import './LibraryHomePage.css'

const tabLabelKey: Record<LibraryTab, string> = {
  favorites: 'libraryHome.tabFavorites',
  local: 'libraryHome.tabLocal',
  dav: 'libraryHome.tabDav',
}

/** Segmented control: 收藏 / 本地 / WebDAV. */
function LibrarySeg({ value, onChange }: { value: LibraryTab; onChange: (next: LibraryTab) => void }) {
  const { t } = useTranslation()
  return (
    <view className='lib-seg'>
      {LIBRARY_TABS.map(tab => (
        <view
          key={tab}
          className={'lib-seg__item' + (tab === value ? ' lib-seg__item--active' : '')}
          bindtap={() => onChange(tab)}
          accessibility-element={true}
          accessibility-label={t(tabLabelKey[tab])}
          data-testid={`library-tab-${tab}`}
        >
          <text className='lib-seg__text'>{t(tabLabelKey[tab])}</text>
        </view>
      ))}
    </view>
  )
}

function PlaylistStripCard({ playlist, onTap }: { playlist: Playlist; onTap: () => void }) {
  const { t } = useTranslation()
  const cover = playlist.coverUrl ? buildCoverUrl(playlist.coverUrl, playlist.updatedAt) : ''
  return (
    <view
      className='lib-pl-card'
      bindtap={onTap}
      accessibility-element={true}
      accessibility-label={playlist.name}
    >
      <view className='lib-pl-card__cover'>
        {cover
          ? <image className='lib-pl-card__img' src={cover} mode='aspectFill' />
          : (
            <view className='lib-pl-card__placeholder'>
              <Icon name='music' size={24} color={ICON_COLORS.contentMuted} />
            </view>
          )}
      </view>
      <text className='lib-pl-card__name' text-maxline='1'>{playlist.name}</text>
      <text className='lib-pl-card__sub' text-maxline='1'>
        {t('discover.countSongs', { value: playlist.songCount })}
      </text>
    </view>
  )
}

/** 收藏 tab: favorite playlists strip + favorite songs list. */
function FavoritesTab() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const playlistsQuery = usePlaylistsInfiniteQuery({ type: 'normal' })
  const playlists = useMemo(
    () => flattenPlaylists(playlistsQuery.data?.pages)
      .filter(p => p.type === 'normal' && !p.isBuiltIn && !p.isHidden)
      .slice(0, 10),
    [playlistsQuery.data],
  )

  const favId = Number(favoritePlaylistId) || 1
  const [keyword, setKeyword] = useState('')
  const debounced = useDebounce(keyword, 350)
  const kw = debounced.trim()
  const { query } = usePlaylistSongsInfiniteQuery(favId, kw ? { keyword: kw } : {}, false)
  const songs = useMemo(() => flattenSongs(query.data?.pages), [query.data?.pages])
  const total = query.data?.pages[0]?.total ?? 0

  const fillRemaining = () => {
    if (total <= songs.length) return
    usePlayerStore.getState().loadRemainingSongsForCurrentPlaylist({
      loadedCount: songs.length,
      total,
      fetch: (offset, limit) =>
        getPlaylistApi().getPlaylistSongs(favId, kw ? { keyword: kw } : {}, { limit, offset }).then(res => res.songs),
    })
  }
  const playSong = (_song: Song, index: number) => {
    void usePlayerStore.getState().playPlaylist(songs, index)
    fillRemaining()
  }

  return (
    <view className='library__content lib-tab'>
      <view className='library__search-bar'>
        <view className='library__search-field'>
          <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
          <Input
            className='library__search-input'
            placeholder={t('libraryHome.searchFavorites')}
            value={keyword}
            confirmType='search'
            onInput={setKeyword}
          />
        </view>
      </view>
      <view className='lib-fav-playlists'>
        <view
          className='lib-section-head'
          bindtap={() => { void navigate({ to: '/library/playlists' }) }}
          accessibility-element={true}
          accessibility-label={t('libraryHome.managePlaylists')}
          data-testid='library-manage-playlists'
        >
          <view className='lib-section-head__title-row'>
            <text className='lib-section-head__title'>{t('libraryHome.favoritePlaylists')}</text>
            <Icon name='chevron-right' size={16} color={ICON_COLORS.contentMuted} />
          </view>
          <text className='lib-section-head__count'>
            {t('discover.countItems', { value: playlists.length })}
          </text>
        </view>
        {playlistsQuery.isPending
          ? <text className='lib-hint'>{t('common.loading')}</text>
          : playlists.length === 0
            ? <text className='lib-hint'>{t('libraryHome.noPlaylists')}</text>
            : (
              <scroll-view className='lib-strip' scroll-orientation='horizontal' enable-nested-scroll={true}>
                <view className='lib-strip__row'>
                  {playlists.map(p => (
                    <PlaylistStripCard
                      key={p.id}
                      playlist={p}
                      onTap={() => { void navigate({ to: '/playlists/$id', params: { id: String(p.id) } }) }}
                    />
                  ))}
                </view>
              </scroll-view>
            )}
      </view>
      <LibraryListPanel
        songs={songs}
        loading={query.isPending}
        error={query.isError}
        keyword={keyword}
        onKeywordChange={setKeyword}
        searchPlaceholder={t('libraryHome.searchFavorites')}
        showSearch={false}
        emptyTitle={t('libraryHome.favoritesEmpty')}
        noResultTitle={t('libraryHome.favoritesNoResult')}
        onRetry={() => { void query.refetch() }}
        hasNextPage={!!query.hasNextPage}
        fetchingNextPage={query.isFetchingNextPage}
        onLoadMore={() => { void query.fetchNextPage() }}
        onPlaySong={playSong}
        header={(
          <view className='lib-section-head lib-section-head--list'>
            <text className='lib-section-head__title'>{t('libraryHome.favoriteSongs')}</text>
            <text className='lib-section-head__count'>
              {t('discover.countSongs', { value: total })}
            </text>
          </view>
        )}
      />
    </view>
  )
}

/** WebDAV tab: sources from the `dav` plugin + DAV songs from the remote list. */
function DavTab() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const plugins = usePluginsQuery()
  const davActive = !!plugins.data?.plugins.some(p => p.entryPath === DAV_ENTRY_PATH && p.isActive)

  const sourcesQuery = useDavSourcesQuery(davActive)
  const rootsQuery = useDavRootsQuery(davActive)
  const sourceList = sourcesQuery.data ?? []
  const roots = rootsQuery.data ?? []

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [syncingId, setSyncingId] = useState('')

  const [keyword, setKeyword] = useState('')
  const debounced = useDebounce(keyword, 350)
  const songsQuery = useDavSongsQuery(debounced)
  const davSongs = useMemo(() => flattenDavSongs(songsQuery.data?.pages), [songsQuery.data?.pages])
  const pagesCount = songsQuery.data?.pages.length ?? 0
  const lastPage = songsQuery.data?.pages[pagesCount - 1]
  const pageTotal = songsQuery.data?.pages[0]?.total ?? 0

  // Remote pages are filtered by plugin_entry_path on the client; keep pulling
  // pages while a page yields no DAV song (bounded so a bad total cannot spin).
  useEffect(() => {
    if (!davActive || !songsQuery.hasNextPage || songsQuery.isFetchingNextPage || songsQuery.isFetching) return
    if (pagesCount === 0 || pagesCount >= 30) return
    if (!pageHasDavSong(lastPage)) void songsQuery.fetchNextPage()
  }, [davActive, songsQuery.hasNextPage, songsQuery.isFetchingNextPage, songsQuery.isFetching, pagesCount, lastPage])

  const saveSource = () => {
    if (saving) return
    if (!name.trim() || !url.trim()) {
      toast.error(t('libraryHome.davSaveFirst'))
      return
    }
    setSaving(true)
    void createDavSource({ name, url, username, password })
      .then(() => {
        toast.success(t('libraryHome.davAdded'))
        setName('')
        setUrl('')
        setUsername('')
        setPassword('')
        setShowForm(false)
        void queryClient.invalidateQueries({ queryKey: davQueryKeys.sources })
        void queryClient.invalidateQueries({ queryKey: davQueryKeys.roots })
      })
      .catch(() => toast.error(t('libraryHome.davSaveFailed')))
      .finally(() => setSaving(false))
  }

  const syncSource = (source: DavSource) => {
    if (syncingId) return
    setSyncingId(source.id)
    const root = roots.find(r => r.configId === source.id)
    const work = root
      ? runDavSync(source.id)
      : startDavSync(source.id, '/').then(() => runDavSync(source.id))
    void work
      .then(() => {
        toast.success(t('libraryHome.davSyncStarted'))
        void queryClient.invalidateQueries({ queryKey: davQueryKeys.roots })
        void queryClient.invalidateQueries({ queryKey: ['library', 'songs'] })
      })
      .catch(() => toast.error(t('libraryHome.davSyncFailed')))
      .finally(() => setSyncingId(''))
  }

  const playSong = (_song: Song, index: number) => {
    void usePlayerStore.getState().playPlaylist(davSongs, index)
  }

  if (!davActive) {
    if (plugins.isPending && !plugins.data) {
      return <LibraryStateMessage text={t('common.loading')} />
    }
    return (
      <view className='library__content'>
        <LibraryStateMessage
          text={t('libraryHome.davPluginMissing')}
          actionLabel={t('libraryHome.davGoPlugins')}
          onAction={() => { void navigate({ to: '/settings/plugins' }) }}
        />
      </view>
    )
  }

  return (
    <view className='library__content lib-tab'>
      <view className='lib-dav-sources'>
        <view className='lib-section-head'>
          <text className='lib-section-head__title'>{t('libraryHome.davSources')}</text>
          <view
            className='lib-section-head__action'
            bindtap={() => setShowForm(v => !v)}
            accessibility-element={true}
            accessibility-label={t('libraryHome.davAddSource')}
            data-testid='dav-add-source'
          >
            <text className='lib-section-head__action-text'>{t('libraryHome.davAddSource')}</text>
          </view>
        </view>
        {showForm
          ? (
            <view className='lib-dav-form'>
              <Input
                className='library__search-input lib-dav-input'
                placeholder={t('libraryHome.davName')}
                value={name}
                onInput={setName}
              />
              <Input
                className='library__search-input lib-dav-input'
                type='text'
                placeholder={t('libraryHome.davUrl')}
                value={url}
                onInput={setUrl}
              />
              <view className='lib-dav-form__row'>
                <Input
                  className='library__search-input lib-dav-input lib-dav-input--half'
                  type='text'
                  placeholder={t('libraryHome.davUsername')}
                  value={username}
                  onInput={setUsername}
                />
                <Input
                  className='library__search-input lib-dav-input lib-dav-input--half'
                  type='password'
                  placeholder={t('libraryHome.davPassword')}
                  value={password}
                  onInput={setPassword}
                />
              </view>
              <view className='lib-dav-form__actions'>
                <view
                  className='lib-btn lib-btn--primary'
                  bindtap={saveSource}
                  accessibility-element={true}
                  accessibility-label={t('libraryHome.davSave')}
                >
                  <text className='lib-btn__text lib-btn__text--primary'>
                    {saving ? t('libraryHome.davSaving') : t('libraryHome.davSave')}
                  </text>
                </view>
                <view
                  className='lib-btn'
                  bindtap={() => setShowForm(false)}
                  accessibility-element={true}
                  accessibility-label={t('libraryHome.davCancel')}
                >
                  <text className='lib-btn__text'>{t('libraryHome.davCancel')}</text>
                </view>
              </view>
            </view>
          )
          : null}
        {sourcesQuery.isPending
          ? <text className='lib-hint'>{t('common.loading')}</text>
          : sourcesQuery.isError
            ? <text className='lib-hint'>{t('libraryHome.loadFailed')}</text>
            : sourceList.length === 0
              ? <text className='lib-hint'>{t('libraryHome.davNoSources')}</text>
              : (
                <scroll-view className='lib-strip lib-strip--sources' scroll-orientation='horizontal' enable-nested-scroll={true}>
                  <view className='lib-strip__row'>
                    {sourceList.map((source) => {
                      const root = roots.find(r => r.configId === source.id)
                      const url = source.url + (root?.path && root.path !== '/' ? root.path : '')
                      return (
                        <view key={source.id} className='lib-src-card'>
                          <view className='lib-src-card__copy'>
                            <view className='lib-src-card__icon'>
                              <Icon name='cloud' size={18} color={ICON_COLORS.primary} />
                            </view>
                            <view className='lib-src-card__text'>
                              <text className='lib-src-card__name' text-maxline='1'>{source.name}</text>
                              <text className='lib-src-card__url' text-maxline='1'>{url}</text>
                            </view>
                          </view>
                          <view
                            className='lib-src-card__sync'
                            bindtap={() => syncSource(source)}
                            accessibility-element={true}
                            accessibility-label={t('libraryHome.davSync')}
                          >
                            <text className='lib-src-card__sync-text'>
                              {syncingId === source.id ? t('libraryHome.davSyncing') : t('libraryHome.davSync')}
                            </text>
                          </view>
                        </view>
                      )
                    })}
                  </view>
                </scroll-view>
              )}
      </view>
      <LibraryListPanel
        songs={davSongs}
        loading={songsQuery.isPending}
        error={songsQuery.isError}
        keyword={keyword}
        onKeywordChange={setKeyword}
        searchPlaceholder={t('libraryHome.searchDav')}
        emptyTitle={sourceList.length > 0 ? t('libraryHome.davNoSongs') : t('libraryHome.davNoSources')}
        emptySubtitle={sourceList.length > 0 ? t('libraryHome.davNoSongsHint') : undefined}
        emptyActionLabel={sourceList.length > 0 ? t('libraryHome.davSync') : t('libraryHome.davAddSource')}
        onEmptyAction={() => {
          if (sourceList.length === 0) {
            setShowForm(true)
          } else {
            const first = sourceList[0]
            if (first) syncSource(first)
          }
        }}
        noResultTitle={t('libraryHome.davNoResult')}
        onRetry={() => { void songsQuery.refetch() }}
        hasNextPage={!!songsQuery.hasNextPage}
        fetchingNextPage={songsQuery.isFetchingNextPage}
        onLoadMore={() => { void songsQuery.fetchNextPage() }}
        onPlaySong={playSong}
        header={(
          <view className='lib-section-head lib-section-head--list'>
            <text className='lib-section-head__title'>{t('libraryHome.davSongs')}</text>
            <text className='lib-section-head__count'>
              {davSongs.length > 0
                ? t('discover.countSongs', { value: davSongs.length })
                : t('discover.countSongs', { value: pageTotal })}
            </text>
          </view>
        )}
      />
    </view>
  )
}

/**
 * `/library` — the redesigned library page: three segmented tabs,
 * 收藏 (favorite playlists + favorite songs), 本地 (existing flat local view) and
 * WebDAV (dav plugin sources + synced WebDAV songs). Legacy `?view=` links map
 * onto these tabs; full playlist management lives at `/library/playlists`.
 */
export function LibraryHomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { tab?: unknown }
  const tab = resolveLibraryTab(search)
  const { isWide, breakpoint, onLayoutChange } = useShellSeededBreakpoint('.library-home')
  const isSongListWide = breakpoint === 'desktop' || breakpoint === 'tv'

  setLastLibrarySearch({ tab })

  const [sortId, setSortId] = useState<LibrarySortId>(DEFAULT_LIBRARY_SORT_ID)
  const [sortOrder, setSortOrder] = useState<SortOrder>(defaultLibrarySortOrder(DEFAULT_LIBRARY_SORT_ID))
  useEffect(() => {
    void readLibrarySort().then(({ id, order }) => {
      setSortId(id)
      setSortOrder(order)
    })
  }, [])
  const onSortChange = (id: LibrarySortId, order: SortOrder) => {
    setSortId(id)
    setSortOrder(order)
    void writeLibrarySort(id, order)
  }

  const selectTab = (next: LibraryTab) => {
    if (next === tab) return
    void navigate({ to: '/library', search: { tab: next } })
  }

  return (
    <LibraryViewportProvider value={{ isWide: false, isSongListWide: false }}>
      <view className={'library library-home' + (isWide ? ' library-home--wide' : '')} bindlayoutchange={onLayoutChange}>
        <view className='library__topbar lib-home__topbar'>
          <text className='library__topbar-title'>{t('nav.library')}</text>
        </view>
        <LibrarySeg value={tab} onChange={selectTab} />
        {tab === 'favorites'
          ? <FavoritesTab />
          : tab === 'local'
            ? (
              <view className='library__content'>
                <FlatSongsView
                  type='local'
                  sortId={sortId}
                  sortOrder={sortOrder}
                  onSortChange={onSortChange}
                  isWide={isSongListWide}
                />
              </view>
            )
            : <DavTab />}
      </view>
    </LibraryViewportProvider>
  )
}
