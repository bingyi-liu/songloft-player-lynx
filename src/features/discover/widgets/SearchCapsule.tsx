import type { ReactNode } from '@lynx-js/react'

import { BackdropBlur } from '../../../shared/ui/BackdropBlur.js'
import { useCapsuleMaterialStyle } from '../../../shared/ui/capsule-material.js'

/**
 * Floating glass search capsule — same material stack as the mini-player
 * (blur → capsule material → acrylic sheet), with the content above the layers.
 * Used on narrow layouts; wide layouts keep the simpler panel surface.
 */
export function SearchCapsule({
  className,
  onTap,
  label,
  testId,
  children,
}: {
  className?: string
  onTap?: () => void
  label?: string
  testId?: string
  children: ReactNode
}) {
  const capsuleMaterialStyle = useCapsuleMaterialStyle()
  return (
    <view
      className={className ? `discover-search-capsule ${className}` : 'discover-search-capsule'}
      bindtap={onTap}
      accessibility-element={onTap != null}
      accessibility-label={label}
      data-testid={testId}
    >
      <BackdropBlur className='ui-backdrop-blur--pill' />
      <view className='ui-capsule-material' style={capsuleMaterialStyle} flatten={false} accessibility-element={false} />
      <view className='discover-search-surface' />
      <view className='discover-search-capsule__content'>{children}</view>
    </view>
  )
}
