import { useTranslation } from 'react-i18next'

import { performRouteBack } from '../../../core/navigation/route-back-action.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import { PlaylistsView } from '../../playlist/widgets/PlaylistsView.js'
import { LibraryViewportProvider } from './library-viewport.js'
import './LibraryPage.css'
import './LibraryHomePage.css'

/**
 * `/library/playlists` — full playlist management (create/edit/pin/hide/delete,
 * reorder) reached from the 收藏 tab's "管理" action. Reuses the existing
 * `PlaylistsView` (normal playlists) so none of that functionality is lost in
 * the redesigned library.
 */
export function LibraryPlaylistsPage() {
  const { t } = useTranslation()
  const { isWide, breakpoint, onLayoutChange } = useShellSeededBreakpoint('.library-playlists')
  const isSongListWide = breakpoint === 'desktop' || breakpoint === 'tv'
  return (
    <LibraryViewportProvider value={{ isWide, isSongListWide }}>
      <view className='library library-playlists' bindlayoutchange={onLayoutChange}>
        <view className='library__topbar library-playlists__topbar'>
          <view
            className='library-playlists__back'
            bindtap={() => performRouteBack()}
            accessibility-element={true}
            accessibility-label={t('common.back')}
            data-testid='library-playlists-back'
          >
            <Icon name='chevron-left' size={24} color={ICON_COLORS.content} />
          </view>
          <text className='library__topbar-title'>{t('libraryHome.allPlaylists')}</text>
        </view>
        <view className='library__content'>
          <PlaylistsView viewMode='grid' showHidden={false} />
        </view>
      </view>
    </LibraryViewportProvider>
  )
}
