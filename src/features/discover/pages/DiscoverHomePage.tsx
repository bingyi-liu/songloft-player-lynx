import type { ReactNode } from '@lynx-js/react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import type { DiscoverRouteState } from '../../../core/navigation/route-back-action.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import type { DiscoverBoard, DiscoverPlaylist, DiscoverSong } from '../api/lxmusic-api.js'
import {
  DISCOVER_KIDS_CATEGORIES,
  useBoardPreviews,
  useDiscoverKidsPlaylists,
  useHotPlaylists,
  useLeaderboardBoards,
} from '../data/discover-queries.js'
import { useDiscoverPlatform } from '../data/discover-store.js'
import { useDiscoverCollectionPlayer } from '../data/use-play-collection.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { useCastStore } from '../../player/store/cast-store.js'
import {
  DiscoverCover,
  EmptyRow,
  LoadError,
  LoadingRow,
  SectionLink,
  SourceTabs,
  formatPlayCount,
} from '../widgets/discover-ui.js'
import { ChartLines, DiscoverPlayButton } from '../widgets/DiscoverCards.js'
import { SearchCapsule } from '../widgets/SearchCapsule.js'
import './discover.css'

/** Mobile uses a horizontal scroller; wide/desktop wraps the same cards into a grid. */
function CardStrip({ wide, extra = '', children }: { wide: boolean; extra?: string; children: ReactNode }) {
  if (wide) {
    return (
      <view className={`discover-strip discover-strip--grid ${extra}`}>
        <view className='discover-strip__row discover-strip__row--grid'>{children}</view>
      </view>
    )
  }
  return (
    <scroll-view className={`discover-strip ${extra}`} scroll-orientation='horizontal' enable-nested-scroll={true}>
      <view className='discover-strip__row'>{children}</view>
    </scroll-view>
  )
}

/**
 * `/` when lxmusic is active — the online discovery feed.
 *
 * Sections: platform tabs, floating glass search entry, 热门歌单, 排行榜, and the
 * three kids categories (中文儿歌 / 英文儿歌 / 儿童故事), each showing hot
 * playlists and linking to the keyword-filtered all-playlists page.
 */
export function DiscoverHomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [source, setSource] = useDiscoverPlatform()
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')

  const hot = useHotPlaylists(source)
  const boards = useLeaderboardBoards(source)
  // Let the two top sections load without competing with 3 kids searches.
  const primarySettled = !hot.isPending && !boards.isPending
  const kids = useDiscoverKidsPlaylists(source, primarySettled)
  const collectionPlayer = useDiscoverCollectionPlayer(source)
  const plugins = usePluginsQuery()
  const miotActive = plugins.data?.plugins.some(p => p.entryPath === 'miot' && p.isActive) === true
  const casting = useCastStore(s => s.casting)
  const castTargetName = useCastStore(s => s.targetName)
  const castDeviceName = useCastStore(s => s.device?.name)
  const topbarTarget = casting ? (castTargetName || castDeviceName || t('cast.speakerFallback')) : t('cast.localShort')

  const openPlaylist = (p: DiscoverPlaylist) => {
    void navigate({
      to: '/discover/playlists/$source/$id',
      params: { source: p.source || source, id: p.id },
      search: { name: p.name, cover: p.cover },
      state: (): DiscoverRouteState => ({ discoverBackTo: { pathname: '/', search: {} } }),
    })
  }
  const openBoard = (b: DiscoverBoard) => {
    void navigate({
      to: '/discover/charts/$source/$board',
      params: { source: b.source || source, board: b.id },
      search: { name: b.name },
      state: (): DiscoverRouteState => ({ discoverBackTo: { pathname: '/', search: {} } }),
    })
  }
  const openSearch = () => {
    void navigate({ to: '/discover/search' })
  }

  const hotItems = (hot.data?.items ?? []).slice(0, isWide ? 12 : 8)
  const boardItems = (boards.data ?? []).slice(0, 6)
  const previews = useBoardPreviews(source, boardItems)
  const previewById = new Map<string, { items: DiscoverSong[]; pending: boolean }>()
  boardItems.forEach((board, index) => {
    const items = previews[index]?.data?.items ?? []
    previewById.set(board.id, { items: items.slice(0, 3), pending: previews[index]?.isPending === true })
  })

  const renderPlaylistCard = (p: DiscoverPlaylist, keyPrefix = '') => {
    const key = `playlist:${p.source || source}:${p.id}`
    return (
      <view
        key={`${keyPrefix}${p.id}`}
        className='discover-hcard'
        bindtap={() => openPlaylist(p)}
        accessibility-element={true}
        accessibility-label={p.name}
      >
        <DiscoverCover src={p.cover} className='discover-hcard__cover' iconSize={26}>
          {p.playCount > 0
            ? (
              <view className='discover-cover__count'>
                <Icon name='play' size={11} color={ICON_COLORS.primaryContent} />
                <text className='discover-cover__count-text'>
                  {formatPlayCount(p.playCount, t('discover.wan'))}
                </text>
              </view>
            )
            : null}
          <DiscoverPlayButton
            className='discover-card-play'
            onTap={() => { void collectionPlayer.togglePlaylist(p) }}
            state={collectionPlayer.cardState(key)}
            label={t('discover.playAll')}
            testId={`discover-play-${keyPrefix}${p.id}`}
          />
        </DiscoverCover>
        <text className='discover-hcard__title'>{p.name}</text>
      </view>
    )
  }

  const hotCards = hotItems.map(p => renderPlaylistCard(p))

  return (
    <view
      className={'discover-page discover-page--home' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <view className='discover-topbar'>
        <SourceTabs source={source} onChange={setSource} />
        {miotActive
          ? (
            <view
              id='cast-anchor-discover'
              className='discover-castchip'
              bindtap={() => useCastStore.getState().openPicker('cast-anchor-discover')}
              accessibility-element={true}
              accessibility-label={`${t('cast.switchDevice')} · ${topbarTarget}`}
              data-testid='discover-cast-chip'
            >
              <view className='discover-castchip__pill'>
                <view className='discover-castchip__icon'>
                  <Icon name={casting ? 'speaker' : 'phone'} size={14} color={ICON_COLORS.primary} />
                  {casting ? <view className='discover-castchip__dot' /> : null}
                </view>
                <text className='discover-castchip__name' text-maxline='1'>{topbarTarget}</text>
                <Icon name='chevron-down' size={10} color={ICON_COLORS.contentMuted} />
              </view>
            </view>
          )
          : null}
      </view>
      <view className={'discover-search-entry-wrap' + (isWide ? '' : ' discover-search-entry-wrap--floating')}>
        {isWide
          ? (
            <view
              className='discover-search-entry'
              bindtap={openSearch}
              accessibility-element={true}
              accessibility-label={t('discover.searchPlaceholder')}
              data-testid='discover-search-entry'
            >
              <view className='discover-search-entry__content'>
                <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
                <text className='discover-search-entry__text'>{t('discover.searchPlaceholder')}</text>
              </view>
            </view>
          )
          : (
            <SearchCapsule
              onTap={openSearch}
              label={t('discover.searchPlaceholder')}
              testId='discover-search-entry'
            >
              <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
              <text className='discover-search-entry__text'>{t('discover.searchPlaceholder')}</text>
            </SearchCapsule>
          )}
      </view>

      <scroll-view className='discover-scroll' scroll-y>
        {isWide ? null : <view className='discover-search-spacer' />}
        <view className='discover-sections'>
          {/* 热门歌单 */}
          <view className='discover-section'>
            <SectionLink
              title={t('discover.hotPlaylists')}
              onTap={() => { void navigate({ to: '/discover/playlists' }) }}
              testId='discover-more-playlists'
            />
            {hot.isPending
              ? <LoadingRow label={t('discover.loading')} />
              : hot.isError
                ? <LoadError onRetry={() => { void hot.refetch() }} />
                : hotItems.length === 0
                  ? <EmptyRow text={t('discover.empty')} />
                  : (
                    isWide
                      ? <CardStrip wide={true}>{hotCards}</CardStrip>
                      : (
                        <scroll-view className='discover-strip discover-strip--two-row' scroll-orientation='horizontal' enable-nested-scroll={true}>
                          <view className='discover-playlist-rows'>
                            <view className='discover-strip__row'>
                              {hotCards.slice(0, Math.max(1, Math.ceil(hotCards.length / 2)))}
                            </view>
                            {hotCards.length > Math.max(1, Math.ceil(hotCards.length / 2))
                              ? (
                                <view className='discover-strip__row'>
                                  {hotCards.slice(Math.max(1, Math.ceil(hotCards.length / 2)))}
                                </view>
                              )
                              : null}
                          </view>
                        </scroll-view>
                      )
                  )}
          </view>

          {/* 排行榜 */}
          <view className='discover-section'>
            <SectionLink
              title={t('discover.charts')}
              onTap={() => { void navigate({ to: '/discover/charts' }) }}
              testId='discover-more-charts'
            />
            {boards.isPending
              ? <LoadingRow label={t('discover.loading')} />
              : boards.isError
                ? <LoadError onRetry={() => { void boards.refetch() }} />
                : boardItems.length === 0
                  ? <EmptyRow text={t('discover.empty')} />
                  : (
                    <CardStrip wide={isWide} extra='discover-strip--charts'>
                      {boardItems.map((b, boardIndex) => {
                        const preview = previewById.get(b.id) ?? { items: [], pending: false }
                        const cover = b.cover || preview.items[0]?.cover || ''
                        const key = `board:${b.source || source}:${b.id}`
                        return (
                          <view
                            key={b.id}
                            className={`discover-chartcard discover-chartcard--tone${(boardIndex % 6) + 1}`}
                            bindtap={() => openBoard(b)}
                            accessibility-element={true}
                            accessibility-label={b.name}
                          >
                            <view className='discover-chartcard__head'>
                              <DiscoverCover src={cover} className='discover-chartcard__cover' iconSize={16} />
                              <text className='discover-chartcard__name' text-maxline='1'>{b.name}</text>
                            </view>
                            <ChartLines songs={preview.items} loading={preview.pending} />
                            <DiscoverPlayButton
                              className='discover-card-play discover-card-play--top'
                              onTap={() => { void collectionPlayer.toggleBoard(b) }}
                              state={collectionPlayer.cardState(key)}
                              label={t('discover.playAll')}
                              testId={`discover-play-board-${b.id}`}
                            />
                          </view>
                        )
                      })}
                    </CardStrip>
                  )}
          </view>

          {/* 少儿频道拆分为 中文儿歌 / 英文儿歌 / 儿童故事，各自展示热门歌单 */}
          {DISCOVER_KIDS_CATEGORIES.map((cat, index) => {
            const query = kids[index]
            const items = (query?.data?.items ?? []).slice(0, isWide ? 12 : 8)
            return (
              <view key={cat.key} className='discover-section'>
                <SectionLink
                  title={t(cat.titleKey)}
                  onTap={() => {
                    void navigate({
                      to: '/discover/playlists',
                      search: { keyword: cat.keyword, title: t(cat.titleKey) },
                    })
                  }}
                  testId={`discover-kids-more-${cat.key}`}
                />
                {query?.isPending
                  ? <LoadingRow label={t('discover.loading')} />
                  : query?.isError
                    ? <LoadError onRetry={() => { void query.refetch() }} />
                    : items.length === 0
                      ? <EmptyRow text={t('discover.empty')} />
                      : (
                        <CardStrip wide={isWide} extra='discover-strip--kids'>
                          {items.map(p => renderPlaylistCard(p, `kids-${cat.key}-`))}
                        </CardStrip>
                      )}
              </view>
            )
          })}
        </view>
        <view className='discover-nav-inset' />
      </scroll-view>
    </view>
  )
}
