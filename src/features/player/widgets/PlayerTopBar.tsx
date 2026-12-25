import { useTranslation } from 'react-i18next'

import type { Song } from '../../../models/song.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { PlayerMoreMenu } from './PlayerMoreMenu.js'
import { useCastStore } from '../store/cast-store.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'

export interface PlayerTopBarProps {
  song: Song
  onClose: () => void
  /** Opens the sleep-timer sheet, reached from the overflow menu. */
  onOpenSleepTimer: () => void
  /** True while a sleep timer is running, so the menu can flag it. */
  timerActive: boolean
}

/**
 * `[collapse ⌄ | device switch | more ⋯]` — three fixed slots.
 *
 * The song metadata lives below the artwork; the top bar carries only navigation
 * and the playback target so the device switch stays horizontally centered
 * between two equal 44px icon buttons.
 */
export function PlayerTopBar({
  song,
  onClose,
  onOpenSleepTimer,
  timerActive,
}: PlayerTopBarProps) {
  const { t } = useTranslation()
  const casting = useCastStore(s => s.casting)
  const castName = useCastStore(s => s.targetName || s.device?.name || '')
  const plugins = usePluginsQuery()
  const canCast = plugins.data?.plugins.some(p => p.entryPath === 'miot' && p.isActive) === true
  const targetLabel = casting ? (castName || t('cast.speakerFallback')) : t('cast.localShort')

  return (
    <view className='full-player__topbar' data-testid='full-player-topbar'>
      <view
        className='full-player__icon-btn'
        bindtap={onClose}
        accessibility-element={true}
        accessibility-label={t('common.collapse')}
        data-testid='full-player-close'
      >
        <Icon name='chevron-down' size={22} color={ICON_COLORS.content} />
      </view>

      <view className='full-player__topbar-center'>
        {casting || canCast
          ? (
            <view
              id='cast-anchor-player'
              className='full-player__cast-pill'
              bindtap={() => useCastStore.getState().openPicker('cast-anchor-player')}
              accessibility-element={true}
              accessibility-label={`${casting ? t('cast.switchDevice') : t('cast.playToSpeaker')} · ${targetLabel}`}
              data-testid={casting ? 'full-player-cast-pill' : 'full-player-cast-entry'}
            >
              <Icon name={casting ? 'speaker' : 'phone'} size={16} color={ICON_COLORS.primary} />
              <text className='full-player__cast-pill-name' text-maxline='1'>{targetLabel}</text>
              {casting ? <view className='full-player__cast-pill-dot' /> : null}
              <Icon name='chevron-down' size={12} color={ICON_COLORS.contentMuted} />
            </view>
          )
          : null}
      </view>

      <view className='full-player__topbar-end'>
        <PlayerMoreMenu song={song} onOpenSleepTimer={onOpenSleepTimer} timerActive={timerActive} />
      </view>
    </view>
  )
}
