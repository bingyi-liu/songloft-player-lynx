import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import type { DiscoverRouteState } from '../../../core/navigation/route-back-action.js'
import { useShellSeededBreakpoint } from '../../../shared/responsive/use-shell-seeded-breakpoint.js'
import type { DiscoverBoard } from '../api/lxmusic-api.js'
import { useBoardPreviews, useLeaderboardBoards } from '../data/discover-queries.js'
import { useDiscoverPlatform } from '../data/discover-store.js'
import { useDiscoverCollectionPlayer } from '../data/use-play-collection.js'
import { ChartLines, DiscoverPlayButton } from '../widgets/DiscoverCards.js'
import {
  DiscoverCover,
  DiscoverTopBar,
  EmptyRow,
  LoadError,
  LoadingRow,
  SourceTabs,
} from '../widgets/discover-ui.js'
import './discover.css'

/** `/discover/charts` — source tabs + every leaderboard of the platform. */
export function AllChartsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [source, setSource] = useDiscoverPlatform()
  const { isWide, onLayoutChange } = useShellSeededBreakpoint('.discover-page')
  const boards = useLeaderboardBoards(source)
  const collectionPlayer = useDiscoverCollectionPlayer(source)
  const boardList = boards.data ?? []
  const previews = useBoardPreviews(source, boardList)

  const openBoard = (b: DiscoverBoard) => {
    void navigate({
      to: '/discover/charts/$source/$board',
      params: { source, board: b.id },
      search: { name: b.name },
      state: (): DiscoverRouteState => ({ discoverBackTo: { pathname: '/discover/charts', search: {} } }),
    })
  }

  return (
    <view
      className={'discover-page' + (isWide ? ' discover-page--wide' : '')}
      bindlayoutchange={onLayoutChange}
    >
      <DiscoverTopBar title={t('discover.allCharts')} />
      <SourceTabs source={source} onChange={setSource} />
      <scroll-view className='discover-scroll' scroll-y>
        <view className='discover-page-body'>
          {boards.isPending
            ? <LoadingRow label={t('discover.loading')} />
            : boards.isError
              ? <LoadError onRetry={() => { void boards.refetch() }} />
              : boardList.length === 0
                ? <EmptyRow text={t('discover.empty')} />
                : (
                  <view className='discover-chartrows'>
                    {boardList.map((board, index) => {
                      const lines = previews[index]?.data?.items.slice(0, 3) ?? []
                      const cover = board.cover || lines[0]?.cover || ''
                      return (
                        <view
                          key={board.id}
                          className={`discover-chartrow discover-chartrow--tone${(index % 6) + 1}`}
                          bindtap={() => openBoard(board)}
                          accessibility-element={true}
                          accessibility-label={board.name}
                          data-testid={`discover-board-${board.id}`}
                        >
                          <DiscoverCover src={cover} className='discover-chartrow__cover' iconSize={26} />
                          <view className='discover-chartrow__copy'>
                            <text className='discover-chartrow__name' text-maxline='1'>{board.name}</text>
                            <ChartLines
                              songs={lines}
                              loading={previews[index]?.isPending === true}
                              skeleton={!!previews[index]}
                              className='discover-chartrow__lines'
                            />
                          </view>
                          <DiscoverPlayButton
                            className='discover-card-play discover-card-play--top'
                            onTap={() => { void collectionPlayer.toggleBoard(board) }}
                            state={collectionPlayer.cardState(`board:${board.source || source}:${board.id}`)}
                            label={t('discover.playAll')}
                            testId={`discover-play-board-${board.id}`}
                          />
                        </view>
                      )
                    })}
                  </view>
                )}
        </view>
        <view className='discover-nav-inset' />
      </scroll-view>
    </view>
  )
}
