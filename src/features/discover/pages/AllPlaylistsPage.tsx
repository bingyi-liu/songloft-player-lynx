import { useEffect, useMemo, useState } from '@lynx-js/react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Input } from '@lynx-js/lynx-ui-input'

import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import type { DiscoverRouteState } from '../../../core/navigation/route-back-action.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import { useDebounce } from '../../library/data/use-debounce.js'
import type { DiscoverPlaylist } from '../api/lxmusic-api.js'
import { useInfiniteSonglists, useSonglistTags } from '../data/discover-queries.js'
import { useDiscoverPlatform } from '../data/discover-store.js'
import { useDiscoverCollectionPlayer } from '../data/use-play-collection.js'
import { PlaylistGrid } from '../widgets/DiscoverCards.js'
import {
  DiscoverTopBar,
  EmptyRow,
  LoadError,
  LoadingRow,
  SourceTabs,
} from '../widgets/discover-ui.js'
import './discover.css'

/**
 * `/discover/playlists` — platform tabs + playlist search + category tags +
 * 3-column playlist grid (all data from lxmusic songlist endpoints).
 */
export function AllPlaylistsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [source, setSource] = useDiscoverPlatform()
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')
  const routeSearch = useSearch({ strict: false }) as { keyword?: string; title?: string }
  const routeKeyword = routeSearch.keyword ?? ''
  const [tagId, setTagId] = useState('')
  const [text, setText] = useState(routeKeyword)
  const keyword = useDebounce(text, 350)
  const searching = keyword.trim().length > 0
  const collectionPlayer = useDiscoverCollectionPlayer(source)
  useEffect(() => { setText(routeKeyword) }, [routeKeyword])

  const tags = useSonglistTags(source)
  const list = useInfiniteSonglists(source, '', tagId, keyword)

  const playlists = useMemo(() => {
    const seen = new Set<string>()
    const out: DiscoverPlaylist[] = []
    for (const page of list.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue
        seen.add(item.id)
        out.push(item)
      }
    }
    return out
  }, [list.data])

  const openPlaylist = (p: DiscoverPlaylist) => {
    void navigate({
      to: '/discover/playlists/$source/$id',
      params: { source, id: p.id },
      search: { name: p.name, cover: p.cover },
      state: (): DiscoverRouteState => ({
        discoverBackTo: {
          pathname: '/discover/playlists',
          search: {
            ...(routeKeyword ? { keyword: routeKeyword } : {}),
            ...(routeSearch.title ? { title: routeSearch.title } : {}),
          },
        },
      }),
    })
  }
  const switchSource = (next: string) => {
    setSource(next)
    setTagId('')
  }
  const tagOptions = [
    { id: '', name: t('discover.categoryHot') },
    ...(tags.data?.hot ?? []),
    ...(tags.data?.tags ?? []),
  ]

  return (
    <view
      className={'discover-page' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <DiscoverTopBar title={routeSearch.title || t('discover.allPlaylists')} />
      <SourceTabs source={source} onChange={switchSource} />
      <view className='discover-searchbox'>
        <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
        <Input
          className='discover-input'
          value={text}
          placeholder={t('discover.searchPlaylists')}
          onInput={(value: string) => setText(value)}
        />
      </view>
      {searching
        ? null
        : (
          <scroll-view className='discover-chips' scroll-orientation='horizontal' enable-nested-scroll={true}>
            <view className='discover-chips__row'>
              {tagOptions.map(tag => (
                <view
                  key={tag.id || 'hot'}
                  className={'discover-chip' + (tag.id === tagId ? ' discover-chip--active' : '')}
                  bindtap={() => setTagId(tag.id)}
                  accessibility-element={true}
                  accessibility-label={tag.name}
                >
                  <text className='discover-chip__text'>{tag.name}</text>
                </view>
              ))}
            </view>
          </scroll-view>
        )}

      <scroll-view className='discover-scroll' scroll-y>
        <view className='discover-page-body'>
          {list.isPending
            ? <LoadingRow label={t('discover.loading')} />
            : list.isError
              ? <LoadError onRetry={() => { void list.refetch() }} />
              : playlists.length === 0
                ? <EmptyRow text={t('discover.empty')} />
                : (
                  <PlaylistGrid
                    playlists={playlists}
                    onTap={openPlaylist}
                    onPlay={(p) => { void collectionPlayer.togglePlaylist(p) }}
                    cardState={collectionPlayer.cardState}
                  />
                )}
          {list.hasNextPage
            ? (
              <view
                className='discover-more'
                bindtap={() => { if (!list.isFetchingNextPage) void list.fetchNextPage() }}
                accessibility-element={true}
                accessibility-label={t('discover.loadMore')}
              >
                <text className='discover-more__text'>
                  {list.isFetchingNextPage ? t('discover.loadingMore') : t('discover.loadMore')}
                </text>
              </view>
            )
            : null}
        </view>
        <view className='discover-nav-inset' />
      </scroll-view>
    </view>
  )
}
