import { useMemo, useState } from '@lynx-js/react'
import { useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { toast } from '../../../shared/ui/toast-store.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import type { DiscoverSong } from '../api/lxmusic-api.js'
import { useInfiniteBoardSongs } from '../data/discover-queries.js'
import { playOnlineSongs } from '../data/play-online.js'
import { platformIdOf } from '../domain/platforms.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { useCastStore } from '../../player/store/cast-store.js'
import { OnlineCollection } from '../widgets/OnlineCollection.js'
import { DiscoverTopBar } from '../widgets/discover-ui.js'
import './discover.css'

/** `/discover/charts/$source/$board` — all songs of one leaderboard. */
export function ChartDetailPage() {
  const { t } = useTranslation()
  const params = useParams({ strict: false }) as { source?: string; board?: string }
  const search = useSearch({ strict: false }) as { name?: string; cover?: string }
  const source = platformIdOf(params.source)
  const boardId = params.board ?? ''
  const title = search.name || t('discover.chartDetail')
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')
  const query = useInfiniteBoardSongs(source, boardId)
  const plugins = usePluginsQuery()
  const canCast = plugins.data?.plugins.some(p => p.entryPath === 'miot' && p.isActive) === true
  const [busy, setBusy] = useState(false)

  const songs = useMemo(() => {
    const seen = new Set<string>()
    const out: DiscoverSong[] = []
    for (const page of query.data?.pages ?? []) {
      for (const song of page.items) {
        if (seen.has(song.key)) continue
        seen.add(song.key)
        out.push(song)
      }
    }
    return out
  }, [query.data])
  const total = query.data?.pages[0]?.total ?? songs.length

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
  const cover = search.cover || songs[0]?.cover || ''

  return (
    <view
      className={'discover-page' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <DiscoverTopBar title={t('discover.charts')} />
      <scroll-view className='discover-scroll' scroll-y>
        <view className='discover-page-body'>
          <OnlineCollection
            title={title}
            cover={cover}
            source={source}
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
