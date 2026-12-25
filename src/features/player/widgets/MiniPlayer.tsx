import { useEffect } from '@lynx-js/react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { buildCoverUrl } from '../../../core/network/url-helper.js'
import { BackdropBlur } from '../../../shared/ui/BackdropBlur.js'
import { useCapsuleMaterialStyle } from '../../../shared/ui/capsule-material.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import type { Song } from '../../../models/song.js'
import { progressOf, usePlayerStore } from '../store/index.js'
import { PlaylistDrawer } from './PlaylistDrawer.js'
import '../../../shared/ui/overlay-motion.css'
import './MiniPlayer.css'

/**
 * Persistent mini-player, mounted in the shell above the bottom nav (narrow) /
 * at the foot of the content column (wide).
 *
 * Compact floating capsule: `[cover] [title / artist] [queue] [play]` over a
 * thin progress line pinned to the bottom edge. The queue button is always
 * present; device switching lives in the page top-right chip. While a speaker
 * cast session is active the player store mirrors the cast status, so
 * title/artist/progress/play state and the base click handler stay identical
 * to local playback.
 */
export function MiniPlayer() {
  const song = usePlayerStore((s) => s.currentSong)
  return song ? <MiniPlayerBar song={song} /> : null
}

function MiniPlayerBar({ song }: { song: Song }) {
  const navigate = useNavigate()
  const capsuleMaterialStyle = useCapsuleMaterialStyle()
  const { t } = useTranslation()
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const isBuffering = usePlayerStore((s) => song.isLive && s.isBuffering)
  const progress = usePlayerStore(progressOf)
  // Leaving the shell (or losing the song) must not leave the queue drawer
  // floating over the next page.
  useEffect(() => () => {
    usePlayerStore.getState().closePlaylistDrawer()
  }, [])

  const cover = song.coverUrl ? buildCoverUrl(song.coverUrl, song.updatedAt) : ''
  const subtitle = [song.artist, song.album].filter(Boolean).join(' · ')
  const pct = `${Math.round(progress * 100)}%`
  return (
    <>
      <view className='mini-player overlay--enter-scale' bindtap={() => navigate({ to: '/player' })} data-testid='mini-player'>
        {/* Panel-mode blur — same reason as the nav capsule: this bar floats over
            scrolling content with no scrim of its own. */}
        <BackdropBlur className='ui-backdrop-blur--pill' />
        <view className='ui-capsule-material' style={capsuleMaterialStyle} flatten={false} accessibility-element={false} />
        <view className='dock-sheet' />
        <view className='mini-player__row'>
          {cover
            ? <image className='mini-player__cover' mode='aspectFill' src={cover} />
            : <view className='mini-player__cover mini-player__cover--empty' />}
          <view className='mini-player__meta'>
            <text className='mini-player__title'>{song.title}</text>
            {subtitle ? <text className='mini-player__subtitle'>{subtitle}</text> : null}
          </view>
          <view
            className='mini-player__btn'
            catchtap={() => usePlayerStore.getState().togglePlaylistDrawer()}
            accessibility-element={true}
            accessibility-label={t('player.queue')}
            data-testid='mini-queue-btn'
          >
            <view className='mini-player__queue'>
              <Icon name='queue' size={20} color={ICON_COLORS.content} />
            </view>
          </view>
          <view
            className='mini-player__play-hit'
            catchtap={() => usePlayerStore.getState().togglePlay()}
            accessibility-element={true}
            accessibility-label={isBuffering ? t('common.loading') : isPlaying ? t('common.pause') : t('common.play')}
            data-testid='mini-play-btn'
          >
            <view className='mini-player__play'>
              <Icon name={isBuffering ? 'loader' : isPlaying ? 'pause' : 'play'} size={20} color={ICON_COLORS.content} />
            </view>
          </view>
        </view>
        <view className='mini-player__progress'>
          <view className='mini-player__progress-fill' style={{ width: pct }} />
        </view>
      </view>
      <PlaylistDrawer />
    </>
  )
}
