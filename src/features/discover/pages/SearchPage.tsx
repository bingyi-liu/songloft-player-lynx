import { useState } from '@lynx-js/react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Input } from '@lynx-js/lynx-ui-input'

import { performRouteBack } from '../../../core/navigation/route-back-action.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { toast } from '../../../shared/ui/toast-store.js'
import type { DiscoverRouteState } from '../../../core/navigation/route-back-action.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import { useDebounce } from '../../library/data/use-debounce.js'
import { useDiscoverCollectionPlayer } from '../data/use-play-collection.js'
import type { DiscoverPlaylist, DiscoverSong } from '../api/lxmusic-api.js'
import {
  useHotSearch,
  usePlaylistSearch,
  useSongSearch,
} from '../data/discover-queries.js'
import { playOnlineSongs } from '../data/play-online.js'
import {
  clearSearchHistory,
  pushSearchHistory,
  useDiscoverPlatform,
  useSearchHistory,
} from '../data/discover-store.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { useCastStore } from '../../player/store/cast-store.js'
import { OnlineSongRow, PlaylistGrid } from '../widgets/DiscoverCards.js'
import { SearchCapsule } from '../widgets/SearchCapsule.js'
import {
  EmptyRow,
  LoadError,
  LoadingRow,
} from '../widgets/discover-ui.js'
import './discover.css'

type SearchFilter = 'songs' | 'playlists'

function hotTone(tag: string): 'hot' | 'new' | '' {
  const value = tag.trim().toLowerCase()
  if (!value) return ''
  if (value === '热' || value === 'hot' || value.includes('热')) return 'hot'
  if (value === '新' || value === 'new' || value.includes('新')) return 'new'
  return ''
}

/**
 * `/discover/search` — search landing (history + hot searches) and aggregate
 * results. Source tabs live on the home feed; search follows the selected one.
 */
export function SearchPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [source] = useDiscoverPlatform()
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')
  const initial = useSearch({ strict: false }) as { keyword?: string }
  const [text, setText] = useState(initial.keyword ?? '')
  const collectionPlayer = useDiscoverCollectionPlayer(source)
  const [filter, setFilter] = useState<SearchFilter>('songs')
  const keyword = useDebounce(text, 350).trim()
  const history = useSearchHistory()
  const [busy, setBusy] = useState(false)
  const plugins = usePluginsQuery()
  const canCast = plugins.data?.plugins.some(p => p.entryPath === 'miot' && p.isActive) === true

  const hot = useHotSearch(source)
  const songsQuery = useSongSearch(source, keyword, filter !== 'playlists')
  const playlistsQuery = usePlaylistSearch(source, keyword, filter === 'playlists')

  const songs = songsQuery.data?.items ?? []
  const playlists = playlistsQuery.data?.items ?? []

  const filters: Array<{ id: SearchFilter; labelKey: string }> = [
    { id: 'songs', labelKey: 'discover.filterSongs' },
    { id: 'playlists', labelKey: 'discover.filterPlaylists' },
  ]

  const playFrom = (index: number) => {
    if (busy || songs.length === 0) return
    setBusy(true)
    if (keyword) pushSearchHistory(keyword)
    void playOnlineSongs(songs, index)
      .catch(() => toast.error(t('discover.playFailed')))
      .finally(() => setBusy(false))
  }
  const castSong = (song: DiscoverSong) => {
    if (busy) return
    setBusy(true)
    if (keyword) pushSearchHistory(keyword)
    void playOnlineSongs([song], 0)
      .then(() => {
        const cast = useCastStore.getState()
        if (!cast.casting) cast.openPicker()
      })
      .catch(() => toast.error(t('discover.playFailed')))
      .finally(() => setBusy(false))
  }
  const openPlaylist = (p: DiscoverPlaylist) => {
    if (keyword) pushSearchHistory(keyword)
    void navigate({
      to: '/discover/playlists/$source/$id',
      params: { source, id: p.id },
      search: { name: p.name, cover: p.cover },
      state: (): DiscoverRouteState => ({
        discoverBackTo: {
          pathname: '/discover/search',
          search: keyword ? { keyword } : {},
        },
      }),
    })
  }
  const applyTerm = (term: string) => {
    setText(term)
    pushSearchHistory(term)
  }

  return (
    <view
      className={'discover-page discover-page--search' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <view className='discover-search-top'>
        <view
          className='discover-back'
          bindtap={() => performRouteBack()}
          accessibility-element={true}
          accessibility-label={t('common.back')}
          data-testid='discover-search-back'
        >
          <Icon name='chevron-left' size={22} color={ICON_COLORS.content} />
        </view>
        {isWide
          ? (
            <view className='discover-searchbox discover-searchbox--inline'>
              <view className='discover-searchbox__content'>
                <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
                <Input
                  className='discover-input'
                  value={text}
                  placeholder={t('discover.searchPlaceholder')}
                  onInput={(value: string) => setText(value)}
                />
                {text
                  ? (
                    <view
                      className='discover-clear'
                      bindtap={() => setText('')}
                      accessibility-element={true}
                      accessibility-label={t('discover.clear')}
                    >
                      <Icon name='x' size={11} color={ICON_COLORS.content} />
                    </view>
                  )
                  : null}
              </view>
            </view>
          )
          : (
            <SearchCapsule className='discover-searchbox--glass'>
              <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
              <Input
                className='discover-input'
                value={text}
                placeholder={t('discover.searchPlaceholder')}
                onInput={(value: string) => setText(value)}
              />
              {text
                ? (
                  <view
                    className='discover-clear'
                    bindtap={() => setText('')}
                    accessibility-element={true}
                    accessibility-label={t('discover.clear')}
                  >
                    <Icon name='x' size={11} color={ICON_COLORS.content} />
                  </view>
                )
                : null}
            </SearchCapsule>
          )}
      </view>

      {keyword
        ? (
          <>
            <view className='discover-filter-row'>
              {filters.map(f => (
                <view
                  key={f.id}
                  className={'discover-chip' + (filter === f.id ? ' discover-chip--active' : '')}
                  bindtap={() => setFilter(f.id)}
                  accessibility-element={true}
                  accessibility-label={t(f.labelKey)}
                  data-testid={`discover-filter-${f.id}`}
                >
                  <text className='discover-chip__text'>{t(f.labelKey)}</text>
                </view>
              ))}
            </view>
            <scroll-view className='discover-scroll' scroll-y>
              <view className='discover-page-body'>
                {filter === 'playlists'
                  ? (
                    <>
                      {playlistsQuery.isPending
                        ? <LoadingRow label={t('discover.loading')} />
                        : playlistsQuery.isError
                          ? <LoadError onRetry={() => { void playlistsQuery.refetch() }} />
                          : playlists.length === 0
                            ? <EmptyRow text={t('discover.noResult')} />
                            : (
                              <>
                                <view className='discover-list-head'>
                                  <text className='discover-list-head__title'>{t('discover.filterPlaylists')}</text>
                                </view>
                                <PlaylistGrid playlists={playlists} onTap={openPlaylist} onPlay={(p) => { void collectionPlayer.togglePlaylist(p) }} cardState={collectionPlayer.cardState} />
                              </>
                            )}
                    </>
                  )
                  : (
                    <>
                      {songsQuery.isPending
                        ? <LoadingRow label={t('discover.loading')} />
                        : songsQuery.isError
                          ? <LoadError onRetry={() => { void songsQuery.refetch() }} />
                          : songs.length === 0
                            ? <EmptyRow text={t('discover.noResult')} />
                            : (
                              <>
                                <view className='discover-list-head'>
                                  <text className='discover-list-head__title'>{t('discover.filterSongs')}</text>
                                </view>
                                <view className='discover-songlist'>
                                  {songs.map((song, index) => (
                                    <OnlineSongRow
                                      key={`${song.key}:${index}`}
                                      song={song}
                                      variant='search'
                                      showCast={canCast}
                                      onCast={() => castSong(song)}
                                      onTap={() => playFrom(index)}
                                    />
                                  ))}
                                </view>
                              </>
                            )}
                    </>
                  )}
              </view>
              <view className='discover-nav-inset' />
            </scroll-view>
          </>
        )
        : (
          <scroll-view className='discover-scroll' scroll-y>
            <view className='discover-page-body'>
              {history.length > 0
                ? (
                  <view className='discover-section'>
                    <view className='discover-history-head'>
                      <text className='discover-history-head__label'>{t('discover.searchHistory')}</text>
                      <view
                        className='discover-history-head__clear'
                        bindtap={clearSearchHistory}
                        accessibility-element={true}
                        accessibility-label={t('discover.clear')}
                      >
                        <text className='discover-history-head__clear-text'>{t('discover.clear')}</text>
                      </view>
                    </view>
                    <view className='discover-term-chips'>
                      {history.map(term => (
                        <view
                          key={term}
                          className='discover-term-chip'
                          bindtap={() => applyTerm(term)}
                          accessibility-element={true}
                          accessibility-label={term}
                        >
                          <text className='discover-term-chip__text'>{term}</text>
                        </view>
                      ))}
                    </view>
                  </view>
                )
                : null}

              <view className='discover-section'>
                <view className='discover-section-head discover-section-head--plain'>
                  <text className='discover-section-head__title'>{t('discover.hotSearch')}</text>
                </view>
                {hot.isPending
                  ? <LoadingRow label={t('discover.loading')} />
                  : hot.isError
                    ? <LoadError onRetry={() => { void hot.refetch() }} />
                    : (hot.data ?? []).length === 0
                      ? <EmptyRow text={t('discover.empty')} />
                      : (
                        <view className='discover-hot-grid'>
                          {(hot.data ?? []).slice(0, 10).map((item, index) => {
                            const tone = hotTone(item.tag)
                            return (
                              <view
                                key={`${item.keyword}:${index}`}
                                className={'discover-hot-card' + (index < 3 ? ` discover-hot-card--top${index + 1}` : '')}
                                bindtap={() => applyTerm(item.keyword)}
                                accessibility-element={true}
                                accessibility-label={item.keyword}
                              >
                                <view className='discover-hot-card__rank'>
                                  <text className='discover-hot-card__rank-text'>{index + 1}</text>
                                </view>
                                <view className='discover-hot-card__body'>
                                  <text className='discover-hot-card__term' text-maxline='1'>{item.keyword}</text>
                                  {item.tag
                                    ? (
                                      <view className={`discover-hot-card__tag${tone ? ` discover-hot-card__tag--${tone}` : ''}`}>
                                        <text className='discover-hot-card__tag-text'>{item.tag}</text>
                                      </view>
                                    )
                                    : null}
                                </view>
                              </view>
                            )
                          })}
                        </view>
                      )}
              </view>
            </view>
            <view className='discover-nav-inset' />
          </scroll-view>
        )}
    </view>
  )
}
