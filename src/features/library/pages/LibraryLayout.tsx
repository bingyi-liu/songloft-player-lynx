import { Outlet } from '@tanstack/react-router'

import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import { LibraryViewportProvider } from './library-viewport.js'

/**
 * Route layout for the library sub-pages (`/library/add`, `/library/category/*`,
 * `/library/folders`, `/playlists/*`): measures the section once and provides
 * the viewport context those pages consume; no rail / view-config chrome.
 */
export function LibraryLayout() {
  const { isWide, breakpoint, onLayoutChange } = useShellSeededBreakpoint('.library-section')
  const isSongListWide = breakpoint === 'desktop' || breakpoint === 'tv'
  return (
    <LibraryViewportProvider value={{ isWide, isSongListWide }}>
      <view className='library-section' bindlayoutchange={onLayoutChange}>
        <Outlet />
      </view>
    </LibraryViewportProvider>
  )
}
