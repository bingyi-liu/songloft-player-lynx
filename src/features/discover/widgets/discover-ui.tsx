import type { ReactNode } from '@lynx-js/react'
import { useTranslation } from 'react-i18next'

import { performRouteBack } from '../../../core/navigation/route-back-action.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { PLATFORMS, platformShort } from '../domain/platforms.js'

/** Horizontal platform tab row: QQ / 网易 / 酷狗 / 酷我 / 咪咕. */
export function SourceTabs({
  source,
  onChange,
}: {
  source: string
  onChange: (next: string) => void
}) {
  const { t } = useTranslation()
  return (
    <scroll-view className='discover-tabs' scroll-orientation='horizontal' enable-nested-scroll={true}>
      <view className='discover-tabs__row'>
        {PLATFORMS.map((p) => {
          const active = p.id === source
          return (
            <view
              key={p.id}
              className={'discover-tab' + (active ? ' discover-tab--active' : '')}
              bindtap={() => onChange(p.id)}
              accessibility-element={true}
              accessibility-label={t(p.labelKey)}
              data-testid={`discover-tab-${p.id}`}
            >
              <text className='discover-tab__text'>{t(p.labelKey)}</text>
              <view className='discover-tab__line' />
            </view>
          )
        })}
      </view>
    </scroll-view>
  )
}

/** Cover box shared by cards, rows and detail headers. */
export function DiscoverCover({
  src,
  className = '',
  iconSize = 22,
  children,
}: {
  src?: string
  className?: string
  iconSize?: number
  children?: ReactNode
}) {
  return (
    <view className={'discover-cover ' + className}>
      {src
        ? <image className='discover-cover__image' src={src} mode='aspectFill' />
        : (
          <view className='discover-cover__empty'>
            <Icon name='music' size={iconSize} color={ICON_COLORS.contentMuted} />
          </view>
        )}
      {children}
    </view>
  )
}

/** Small platform label (QQ / 网易 / 酷狗 / 酷我 / 咪咕). */
export function SourceBadge({ source }: { source: string }) {
  const short = platformShort(source)
  if (!short) return null
  const tone = PLATFORMS.find(p => p.id === source)?.id ?? 'other'
  return (
    <view className={`discover-badge discover-badge--${tone}`}>
      <text className='discover-badge__text'>{short}</text>
    </view>
  )
}

/** Section heading that navigates to its "all" page; whole row is ≥44px. */
export function SectionLink({
  title,
  onTap,
  testId,
}: {
  title: string
  onTap: () => void
  testId?: string
}) {
  return (
    <view
      className='discover-section-head'
      bindtap={onTap}
      accessibility-element={true}
      accessibility-label={title}
      data-testid={testId}
    >
      <text className='discover-section-head__title'>{title}</text>
      <Icon name='chevron-right' size={18} color={ICON_COLORS.contentMuted} />
    </view>
  )
}

/** Inline error with retry. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <view className='discover-error'>
      <text className='discover-error__text'>{t('discover.loadFailed')}</text>
      <view
        className='discover-retry'
        bindtap={onRetry}
        accessibility-element={true}
        accessibility-label={t('discover.retry')}
      >
        <text className='discover-retry__text'>{t('discover.retry')}</text>
      </view>
    </view>
  )
}

export function LoadingRow({ label }: { label: string }) {
  return (
    <view className='discover-loading'>
      <text className='discover-loading__text'>{label}</text>
    </view>
  )
}

export function EmptyRow({ text }: { text: string }) {
  return (
    <view className='discover-empty'>
      <text className='discover-empty__text'>{text}</text>
    </view>
  )
}

/** Formats seconds as `m:ss`. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

/** Formats play counts: 1.2万 / 8600. */
export function formatPlayCount(count: number, wan: string): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  if (count >= 10_000) {
    const v = count / 10_000
    return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}${wan}`
  }
  return String(Math.round(count))
}

/** Sub-page topbar: back arrow + centred title. */
export function DiscoverTopBar({ title }: { title: string }) {
  const { t } = useTranslation()
  return (
    <view className='discover-topbar discover-topbar--sub'>
      <view
        className='discover-back'
        bindtap={() => performRouteBack()}
        accessibility-element={true}
        accessibility-label={t('common.back')}
        data-testid='discover-back'
      >
        <Icon name='chevron-left' size={22} color={ICON_COLORS.content} />
      </view>
      <text className='discover-topbar__heading' text-maxline='1'>{title}</text>
      <view className='discover-back discover-back--ghost' />
    </view>
  )
}
