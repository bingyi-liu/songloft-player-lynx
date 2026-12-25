import { useTranslation } from 'react-i18next'

import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import type { DiscoverPlaylist, DiscoverSong } from '../api/lxmusic-api.js'
import { DiscoverCover, SourceBadge, formatClock, formatPlayCount } from './discover-ui.js'

/** Three-line chart preview shared by home cards, chart list rows and detail hero. */
export function ChartLines({
  songs,
  loading = false,
  skeleton = true,
  className = '',
}: {
  songs: ReadonlyArray<DiscoverSong>
  loading?: boolean
  skeleton?: boolean
  className?: string
}) {
  const lines = songs.slice(0, 3)
  if (lines.length === 0 && !loading && !skeleton) return null
  return (
    <view className={'discover-clines ' + className}>
      {lines.length > 0
        ? lines.map((song, index) => (
          <view key={`${song.key}:${index}`} className='discover-cline'>
            <text className='discover-cline__index'>{index + 1}</text>
            <text className='discover-cline__title' text-maxline='1'>{song.title}</text>
            {song.artist
              ? <text className='discover-cline__artist' text-maxline='1'>{song.artist}</text>
              : null}
          </view>
        ))
        : [0, 1, 2].map(i => (
          <view key={i} className='discover-cline'>
            <view className='discover-cline__skeleton' />
          </view>
        ))}
    </view>
  )
}


/** Accent play disc used inside playlist/chart cards (44px hit, 36px disc). */
export function DiscoverPlayButton({
  onTap,
  label,
  state = 'idle',
  testId,
  className = '',
}: {
  onTap: () => void
  label: string
  state?: 'idle' | 'loading' | 'playing' | 'paused'
  testId?: string
  className?: string
}) {
  const icon = state === 'loading' ? 'loader' : state === 'playing' ? 'pause' : 'play'
  return (
    <view
      className={className ? `discover-playbtn ${className}` : 'discover-playbtn'}
      catchtap={state === 'loading' ? undefined : onTap}
      accessibility-element={true}
      accessibility-label={label}
      data-testid={testId}
    >
      <view className='discover-playbtn__glyph'>
        <Icon name={icon} size={state === 'loading' ? 18 : 20} color={ICON_COLORS.primaryContent} />
      </view>
    </view>
  )
}

/** Grid card for an online playlist (used by all-playlists and search). */
export function PlaylistCardView({
  playlist,
  onTap,
  onPlay,
  playState = 'idle',
}: {
  playlist: DiscoverPlaylist
  onTap: (playlist: DiscoverPlaylist) => void
  onPlay?: (playlist: DiscoverPlaylist) => void
  playState?: 'idle' | 'loading' | 'playing' | 'paused'
}) {
  const { t } = useTranslation()
  return (
    <view
      className='discover-pl-card'
      bindtap={() => onTap(playlist)}
      accessibility-element={true}
      accessibility-label={playlist.name}
    >
      <DiscoverCover src={playlist.cover} className='discover-pl-card__cover' iconSize={26}>
        {playlist.playCount > 0
          ? (
            <view className='discover-cover__count'>
              <Icon name='play' size={11} color={ICON_COLORS.primaryContent} />
              <text className='discover-cover__count-text'>{formatPlayCount(playlist.playCount, t('discover.wan'))}</text>
            </view>
          )
          : null}
        {onPlay
          ? (
            <DiscoverPlayButton
              className='discover-card-play'
              onTap={() => onPlay(playlist)}
              state={playState}
              label={t('discover.playAll')}
              testId={`discover-play-playlist-${playlist.id}`}
            />
          )
          : null}
      </DiscoverCover>
      <text className='discover-pl-card__name'>{playlist.name}</text>
    </view>
  )
}

/** Responsive grid of online playlists (3 columns on phones, more on wide). */
export function PlaylistGrid({
  playlists,
  onTap,
  onPlay,
  cardState,
}: {
  playlists: DiscoverPlaylist[]
  onTap: (playlist: DiscoverPlaylist) => void
  onPlay?: (playlist: DiscoverPlaylist) => void
  cardState?: (key: string) => 'idle' | 'loading' | 'playing' | 'paused'
}) {
  return (
    <view className='discover-pl-grid'>
      {playlists.map(p => (
        <PlaylistCardView
          key={p.id}
          playlist={p}
          onTap={onTap}
          onPlay={onPlay}
          playState={cardState ? cardState(`playlist:${p.source}:${p.id}`) : 'idle'}
        />
      ))}
    </view>
  )
}

/** Online song row: chart-detail variant (index + cover + copy + duration) and
 * search variant (cover + copy + source badge + direct cast button). */
export function OnlineSongRow({
  song,
  index,
  showIndex = false,
  variant = 'detail',
  showCast = false,
  onCast,
  onTap,
}: {
  song: DiscoverSong
  index?: number
  showIndex?: boolean
  variant?: 'detail' | 'search'
  showCast?: boolean
  onCast?: () => void
  onTap: () => void
}) {
  const searchVariant = variant === 'search'
  return (
    <view
      className='discover-song'
      bindtap={onTap}
      accessibility-element={true}
      accessibility-label={song.title}
      data-testid={`discover-song-${song.key}`}
    >
      {showIndex
        ? (
          <text className={'discover-song__index' + (typeof index === 'number' && index < 3 ? ' discover-song__index--top' : '')}>
            {typeof index === 'number' ? index + 1 : ''}
          </text>
        )
        : null}
      <DiscoverCover src={song.cover} className='discover-song__cover' iconSize={18} />
      <view className='discover-song__copy'>
        <text className='discover-song__title' text-maxline='1'>{song.title}</text>
        <text className='discover-song__sub' text-maxline='1'>
          {[song.artist || '', song.album || ''].filter(Boolean).join(' · ')}
        </text>
      </view>
      {searchVariant
        ? (
          <>
            <SourceBadge source={song.source} />
            {showCast
              ? (
                <view
                  className='discover-castbtn'
                  catchtap={onCast}
                  accessibility-element={true}
                  accessibility-label={song.title}
                  data-testid={`discover-cast-${song.key}`}
                >
                  <Icon name='speaker' size={17} color={ICON_COLORS.primary} />
                </view>
              )
              : null}
          </>
        )
        : (
          <>
            {song.durationSec > 0
              ? <text className='discover-song__duration'>{formatClock(song.durationSec)}</text>
              : null}
            <view className='discover-song__more'>
              <Icon name='more' size={18} color={ICON_COLORS.contentMuted} />
            </view>
          </>
        )}
    </view>
  )
}

/** Primary / soft action pill (播放全部 / 播放到音箱 / 加载更多). */
export function DiscoverAction({
  label,
  onTap,
  tone = 'primary',
  icon,
  disabled = false,
  testId,
}: {
  label: string
  onTap: () => void
  tone?: 'primary' | 'soft' | 'neutral'
  icon?: 'play' | 'speaker'
  disabled?: boolean
  testId?: string
}) {
  const resolvedIcon = icon ?? (tone === 'primary' ? 'play' : undefined)
  const iconColor = tone === 'primary' ? ICON_COLORS.primaryContent : ICON_COLORS.primary
  return (
    <view
      className={`discover-action discover-action--${tone}` + (disabled ? ' discover-action--disabled' : '')}
      bindtap={disabled ? undefined : onTap}
      accessibility-element={true}
      accessibility-label={label}
      data-testid={testId}
    >
      {resolvedIcon
        ? <Icon name={resolvedIcon} size={16} color={iconColor} />
        : null}
      <text className={`discover-action__text discover-action__text--${tone}`}>{label}</text>
    </view>
  )
}
