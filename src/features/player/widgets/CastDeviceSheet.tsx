import { useTranslation } from 'react-i18next'

import { useBackHandler } from '../../../shared/nav/use-back-handler.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { ModalMaterial } from '../../../shared/ui/ModalMaterial.js'
import type { CastTarget } from '../api/cast-api.js'
import { useCastStore } from '../store/cast-store.js'
import '../../../shared/ui/overlay-motion.css'
import './CastDeviceSheet.css'

/**
 * 「切换设备」 bottom sheet — the Xiaomi-speaker-app-style target picker for the
 * cast pipeline. Opened from the mini player's device chip and the full player's
 * casting pill. Selecting a target pauses the old speaker before starting the
 * new one (see cast-store.connect); 本机播放 stops the cast session and resumes
 * local playback from the speaker's position.
 */
export function CastDeviceSheet() {
  const { t } = useTranslation()
  const open = useCastStore(s => s.pickerOpen)
  const targets = useCastStore(s => s.targets)
  const error = useCastStore(s => s.targetsError)
  const casting = useCastStore(s => s.casting)
  const device = useCastStore(s => s.device)
  const busy = useCastStore(s => s.busy)
  const actionError = useCastStore(s => s.error)
  const position = useCastStore(s => s.pickerPosition)
  const close = useCastStore(s => s.closePicker)

  // `open` starts false (store initial state), so this layer only registers on
  // top of the back stack after the user opens it.
  useBackHandler(open, () => {
    close()
    return true
  })

  if (!open) return null

  const isCurrent = (target: CastTarget) => casting && device != null
    && device.account_id === target.accountId
    && device.device_id === target.deviceId

  const selectTarget = (target: CastTarget) => {
    if (busy || !target.online) return
    void useCastStore.getState().connect(target)
  }

  return (
    <view className='cast-sheet'>
      <view className='cast-sheet__backdrop' bindtap={close} />
      <view className='cast-sheet__panel overlay--enter-scale' style={position} catchtap={() => {}}>
        <ModalMaterial shape='dialog' />
        <view className='cast-sheet__nav'>
          <text className='cast-sheet__title'>{t('cast.switchDevice')}</text>
          <view
            className='cast-sheet__close'
            catchtap={close}
            accessibility-element={true}
            accessibility-label={t('cast.close')}
            data-testid='cast-sheet-close'
          >
            <Icon name='x' size={18} color={ICON_COLORS.content} />
          </view>
        </view>
        <scroll-view className='cast-sheet__scroll' scroll-y>
          <view className='cast-sheet__group'>
          <view
            className={'cast-sheet__row' + (!casting ? ' cast-sheet__row--current' : '')}
            bindtap={busy ? undefined : () => { void useCastStore.getState().connectLocal() }}
            accessibility-element={true}
            accessibility-label={t('cast.localPlayback')}
            data-testid='cast-target-local'
          >
            <view className='cast-sheet__icon cast-sheet__icon--local'>
              <Icon name='phone' size={18} color={ICON_COLORS.primaryContent} />
            </view>
            <view className='cast-sheet__copy'>
              <text className='cast-sheet__name'>{t('cast.localPlayback')}</text>
              <text className='cast-sheet__sub'>{t('cast.thisDevice')}</text>
            </view>
            {!casting
              ? (
                <view className='cast-sheet__check'>
                  <Icon name='check' size={14} color={ICON_COLORS.primaryContent} />
                </view>
              )
              : null}
          </view>

          {error
            ? (
              <view className='cast-sheet__state'>
                <text className='cast-sheet__state-text cast-sheet__state-text--error'>{t('cast.loadFailed')}</text>
                <view
                  className='cast-sheet__retry'
                  bindtap={() => { void useCastStore.getState().loadTargets() }}
                  accessibility-element={true}
                  accessibility-label={t('cast.retry')}
                >
                  <text className='cast-sheet__retry-text'>{t('cast.retry')}</text>
                </view>
              </view>
            )
            : null}

          {targets.map((target) => {
            const current = isCurrent(target)
            return (
              <view
                key={target.key}
                className={'cast-sheet__row' + (target.online ? '' : ' cast-sheet__row--offline') + (current ? ' cast-sheet__row--current' : '')}
                bindtap={target.online && !busy ? () => selectTarget(target) : undefined}
                accessibility-element={true}
                accessibility-label={target.name}
                accessibility-traits={target.online ? 'button' : 'disabled'}
                data-testid={`cast-target-${target.key}`}
              >
                <view className={'cast-sheet__icon ' + (target.kind === 'group' ? 'cast-sheet__icon--group' : 'cast-sheet__icon--speaker') + (target.online ? '' : ' cast-sheet__icon--offline')}>
                  <Icon name={target.kind === 'group' ? 'queue' : 'speaker'} size={18} color={ICON_COLORS.primaryContent} />
                </view>
                <view className='cast-sheet__copy'>
                  <text className='cast-sheet__name' text-maxline='1'>{target.name}</text>
                  <text className='cast-sheet__sub' text-maxline='1'>
                    {target.online
                      ? (current
                        ? t('cast.playingHere')
                        : (target.kind === 'group'
                          ? t('cast.groupMembersIdle', { value: target.members.length })
                          : t('cast.online')))
                      : t('cast.offline')}
                  </text>
                </view>
                {current
                  ? (
                    <view className='cast-sheet__check'>
                      <Icon name='check' size={14} color={ICON_COLORS.primaryContent} />
                    </view>
                  )
                  : !target.online
                    ? <text className='cast-sheet__offline'>{t('cast.offline')}</text>
                    : null}
              </view>
            )
          })}
          </view>
        </scroll-view>
        {actionError
          ? <text className='cast-sheet__error'>{t(actionError.startsWith('cast.') ? actionError : 'cast.actionFailed')}</text>
          : null}
      </view>
    </view>
  )
}

/** The text shown on the mini-player device chip: target name or 本机. */
export function useCastChipLabel(): { casting: boolean; label: string; busy: boolean } {
  const { t } = useTranslation()
  const casting = useCastStore(s => s.casting)
  const name = useCastStore(s => s.targetName)
  const device = useCastStore(s => s.device)
  const busy = useCastStore(s => s.busy)
  return {
    casting,
    busy,
    label: casting ? (name || device?.name || t('cast.speakerFallback')) : t('cast.localShort'),
  }
}
