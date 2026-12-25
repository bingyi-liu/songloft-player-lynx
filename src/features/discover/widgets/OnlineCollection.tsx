import { useTranslation } from 'react-i18next'

import type { DiscoverSong } from '../api/lxmusic-api.js'
import { DiscoverAction, OnlineSongRow } from './DiscoverCards.js'
import {
  DiscoverCover,
  EmptyRow,
  LoadError,
  LoadingRow,
  SourceBadge,
} from './discover-ui.js'

/**
 * Shared body for online collections (a leaderboard chart or a playlist):
 * 100px cover + source badge + title hero, two-pill action row (播放全部 /
 * 播放到音箱 when casting is available), then the song list.
 */
export function OnlineCollection({
  title,
  cover,
  source,
  subtitle,
  songs,
  total,
  loading,
  error,
  onRetry,
  onPlayFrom,
  onCast,
  canCast = false,
  busy,
  hasNextPage,
  fetchingMore,
  onLoadMore,
}: {
  title: string
  cover?: string
  source: string
  subtitle?: string
  songs: DiscoverSong[]
  total: number
  loading: boolean
  error: boolean
  onRetry: () => void
  onPlayFrom: (index: number) => void
  onCast?: () => void
  canCast?: boolean
  busy: boolean
  hasNextPage: boolean
  fetchingMore: boolean
  onLoadMore: () => void
}) {
  const { t } = useTranslation()
  const heroCover = cover || songs[0]?.cover || ''
  return (
    <view className='discover-collection'>
      <view className='discover-collection__head'>
        <DiscoverCover src={heroCover} className='discover-collection__cover' iconSize={30} />
        <view className='discover-collection__copy'>
          <SourceBadge source={source} />
          <text className='discover-collection__title' text-maxline='2'>{title}</text>
          {subtitle
            ? <text className='discover-collection__sub' text-maxline='1'>{subtitle}</text>
            : null}
        </view>
      </view>
      <view className='discover-collection__actions'>
        <DiscoverAction
          label={t('discover.playAll')}
          onTap={() => onPlayFrom(0)}
          disabled={busy || songs.length === 0}
          testId='discover-play-all'
        />
        {canCast && onCast
          ? (
            <DiscoverAction
              label={t('discover.playToSpeaker')}
              tone='soft'
              icon='speaker'
              onTap={onCast}
              disabled={busy || songs.length === 0}
              testId='discover-play-to-speaker'
            />
          )
          : null}
      </view>
      <view className='discover-list-head'>
        <text className='discover-list-head__title'>{t('discover.songList')}</text>
        <text className='discover-list-head__count'>
          {total > 0 ? t('discover.countSongs', { value: total }) : ''}
        </text>
      </view>
      {loading
        ? <LoadingRow label={t('discover.loading')} />
        : error
          ? <LoadError onRetry={onRetry} />
          : songs.length === 0
            ? <EmptyRow text={t('discover.empty')} />
            : (
              <view className='discover-songlist'>
                {songs.map((song, index) => (
                  <OnlineSongRow
                    key={`${song.key}:${index}`}
                    song={song}
                    index={index}
                    showIndex
                    onTap={() => onPlayFrom(index)}
                  />
                ))}
              </view>
            )}
      {hasNextPage
        ? (
          <view
            className='discover-more'
            bindtap={() => { if (!fetchingMore) onLoadMore() }}
            accessibility-element={true}
            accessibility-label={t('discover.loadMore')}
          >
            <text className='discover-more__text'>
              {fetchingMore ? t('discover.loadingMore') : t('discover.loadMore')}
            </text>
          </view>
        )
        : null}
    </view>
  )
}
