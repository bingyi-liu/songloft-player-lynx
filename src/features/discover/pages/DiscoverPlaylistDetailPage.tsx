import { useMemo, useState } from '@lynx-js/react'
import { useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { toast } from '../../../shared/ui/toast-store.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import type { DiscoverSong } from '../api/lxmusic-api.js'
import { usePlaylistDetail } from '../data/discover-queries.js'
import { playOnlineSongs } from '../data/play-online.js'
import { platformIdOf } from '../domain/platforms.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { useCastStore } from '../../player/store/cast-store.js'
import { OnlineCollection } from '../widgets/OnlineCollection.js'
import { DiscoverTopBar, formatPlayCount } from '../widgets/discover-ui.js'
import './discover.css'

/** `/discover/playlists/$source/$id` — one online playlist with its songs. */
export function DiscoverPlaylistDetailPage() {
  const { t } = useTranslation()
  const params = useParams({ strict: false }) as { source?: string; id?: string }
  const search = useSearch({ strict: false }) as { name?: string; cover?: string }
  const source = platformIdOf(params.source)
  const id = params.id ?? ''
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')
  const query = usePlaylistDetail(source, id, search.name, search.cover)
  const plugins = usePluginsQuery()
  const canCast = plugins.data?.plugins.some(p => p.entryPath === 'miot' && p.isActive) === true
  const [busy, setBusy] = useState(false)

  const info = query.data?.pages[0]?.info
  const songs = useMemo(() => {
    const seen = new Set<string>()
    const out: DiscoverSong[] = []
    for (const page of query.data?.pages ?? []) {
      for (const song of page.songs) {
        if (seen.has(song.key)) continue
        seen.add(song.key)
        out.push(song)
      }
    }
    return out
  }, [query.data])
  const total = query.data?.pages[0]?.total ?? songs.length
  const title = info?.name || search.name || t('discover.playlistDetail')
  const cover = info?.cover || search.cover || songs[0]?.cover || ''
  const count = info ? formatPlayCount(info.playCount, t('discover.wan')) : ''
  const subtitle = info
    ? [info.author, count ? t('discover.playCount', { plays: count }) : ''].filter(Boolean).join(' · ')
    : ''

  const playFrom = (index: number) => {
    if (busy || songs.length === 0) return
    setBusy(true)
    void playOnlineSongs(songs, index)
      .catch(() => toast.error(t('discover.playFailed')))
      .finally(() => setBusy(false))
  }
  const castList = () => {
    if (busy || songs.length === 0) return
    setBusy(true)
    void playOnlineSongs(songs, 0)
      .then(() => {
        const cast = useCastStore.getState()
        if (!cast.casting) cast.openPicker()
      })
      .catch(() => toast.error(t('discover.playFailed')))
      .finally(() => setBusy(false))
  }

  return (
    <view
      className={'discover-page' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <DiscoverTopBar title={t('discover.playlistDetail')} />
      <scroll-view className='discover-scroll' scroll-y>
        <view className='discover-page-body'>
          <OnlineCollection
            title={title}
            cover={cover}
            source={source}
            subtitle={subtitle}
            songs={songs}
            total={total}
            loading={query.isPending}
            error={query.isError}
            onRetry={() => { void query.refetch() }}
            onPlayFrom={playFrom}
            canCast={canCast}
            onCast={castList}
            busy={busy}
            hasNextPage={!!query.hasNextPage}
            fetchingMore={query.isFetchingNextPage}
            onLoadMore={() => { void query.fetchNextPage() }}
          />
        </view>
        <view className='discover-nav-inset' />
      </scroll-view>
    </view>
  )
}
