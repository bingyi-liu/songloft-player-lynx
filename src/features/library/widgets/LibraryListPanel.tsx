import { useCallback, useRef, type ReactNode } from '@lynx-js/react'
import { useTranslation } from 'react-i18next'
import { Input } from '@lynx-js/lynx-ui-input'

import type { Song } from '../../../models/song.js'
import { Icon, ICON_COLORS } from '../../../shared/ui/Icon.js'
import { useScrollNotifier } from '../../../shared/nav/scroll-visibility.js'
import { LibraryStateMessage } from './LibraryStateMessage.js'
import { SongListRow } from './SongListRow.js'
import { VirtualList } from './VirtualList.js'

const songKey = (song: Song) => String(song.id)

/**
 * Search + state + virtualized song list shared by the new library tabs
 * (收藏的歌曲 / WebDAV 歌曲). Rows are the standard `SongListRow`, so favorite
 * hearts, long-press menus, the global add-to-playlist sheet and the root
 * `SongRowOverlays` all keep working exactly as in the old library views.
 */
export function LibraryListPanel({
  songs,
  loading,
  error,
  keyword,
  onKeywordChange,
  searchPlaceholder,
  emptyTitle,
  emptySubtitle,
  emptyActionLabel,
  onEmptyAction,
  noResultTitle,
  onRetry,
  hasNextPage,
  fetchingNextPage,
  onLoadMore,
  onPlaySong,
  header,
  showSearch = true,
}: {
  songs: Song[]
  loading: boolean
  error: boolean
  keyword: string
  onKeywordChange: (value: string) => void
  searchPlaceholder: string
  emptyTitle: string
  emptySubtitle?: string
  emptyActionLabel?: string
  onEmptyAction?: () => void
  noResultTitle: string
  onRetry: () => void
  hasNextPage: boolean
  fetchingNextPage: boolean
  onLoadMore: () => void
  onPlaySong: (song: Song, index: number) => void
  header?: ReactNode
  showSearch?: boolean
}) {
  const { t } = useTranslation()
  const { onScroll: onScrollEdge } = useScrollNotifier()
  const tapRef = useRef(onPlaySong)
  tapRef.current = onPlaySong
  const handleTap = useCallback((song: Song, index: number) => tapRef.current(song, index), [])
  const renderSong = useCallback(
    (song: Song, index: number) => <SongListRow song={song} index={index} onTap={handleTap} />,
    [handleTap],
  )
  const hasKeyword = keyword.trim().length > 0

  return (
    <view className='library__songs-view'>
      {showSearch
        ? (
          <view className='library__search-bar'>
            <view className='library__search-field'>
              <Icon name='search' size={16} color={ICON_COLORS.contentMuted} />
              <Input
                className='library__search-input'
                placeholder={searchPlaceholder}
                value={keyword}
                confirmType='search'
                onInput={onKeywordChange}
              />
            </view>
          </view>
        )
        : null}
      {header}
      {loading
        ? <LibraryStateMessage text={t('library.loadingSongs')} />
        : error && songs.length === 0
          ? (
            <LibraryStateMessage
              text={t('libraryHome.loadFailed')}
              tone='error'
              actionLabel={t('libraryHome.retry')}
              onAction={onRetry}
            />
          )
          : songs.length === 0 && !hasNextPage
            ? (
              <LibraryStateMessage
                text={hasKeyword ? noResultTitle : emptyTitle}
                subtext={hasKeyword ? undefined : emptySubtitle}
                actionLabel={hasKeyword ? undefined : emptyActionLabel}
                onAction={hasKeyword ? undefined : onEmptyAction}
              />
            )
            : (
              <VirtualList<Song>
                scrollIndicator
                className='library__list'
                estimatedItemHeight={64}
                lowerThreshold={768}
                items={songs}
                itemKey={songKey}
                onScroll={onScrollEdge}
                renderItem={renderSong}
                onEndReached={() => { if (hasNextPage && !fetchingNextPage) onLoadMore() }}
                footer={
                  <view className='library__nav-inset'>
                    {fetchingNextPage
                      ? (
                        <view className='library__footer'>
                          <text className='library__footer-text'>{t('common.loadingMore')}</text>
                        </view>
                      )
                      : null}
                  </view>
                }
              />
            )}
    </view>
  )
}
